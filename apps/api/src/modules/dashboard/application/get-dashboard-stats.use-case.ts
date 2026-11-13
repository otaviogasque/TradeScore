import { Injectable } from '@nestjs/common';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { CustomerDerivedStatus } from '../../customers/domain/customer-summary';
import { CustomerStatsRow } from '../../customers/infra/customer-stats.sql';
import { resolveLateFeeConfig } from '../../customers/domain/late-fee-config';
import { SharedCacheService } from '../../../shared/cache/shared-cache.service';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { toSettingsMap } from '../../settings/domain/settings.entity';

/**
 * 60s, e curto de proposito.
 *
 * Desde 22/09/2026 o cache e compartilhado entre as instancias (tabela
 * shared_cache), entao o ganho ja nao depende de um TTL longo: uma instancia
 * aproveita o que a outra calculou. Antes era um Map na memoria do processo,
 * que em serverless nascia vazio a cada instancia e praticamente nunca pegava.
 *
 * Para subir este valor, antes e preciso invalidar `dashboard-stats` tambem nas
 * mutacoes de NEGOCIACAO (criar, fechar, arquivar, aprovar desconto) — elas
 * movem `activeNegotiations` e `recoveredThisMonth` e hoje nao invalidam nada.
 * Com 60s a defasagem e curta o bastante para ninguem notar; com 5 minutos, o
 * operador criaria uma negociacao e o painel nao se mexeria.
 */
const CACHE_TTL_MS = 60_000;

const ACTIVE_CUSTOMER_STATUSES: CustomerDerivedStatus[] = ['ativo', 'em_negociacao'];
const ACTIVE_NEGOTIATION_STATUSES = new Set(['IN_PROGRESS', 'AGREED']);

const STATUS_ORDER: CustomerDerivedStatus[] = ['ativo', 'em_negociacao', 'em_dia', 'quitado', 'inativo'];
const STATUS_LABELS: Record<CustomerDerivedStatus, { name: string; color: string }> = {
  ativo: { name: 'Inadimplente', color: '#ef4444' },
  em_negociacao: { name: 'Em Negociação', color: '#f59e0b' },
  em_dia: { name: 'Em dia', color: '#3b82f6' },
  quitado: { name: 'Adimplente', color: '#10b981' },
  inativo: { name: 'Inativo', color: '#6b7280' },
};

/**
 * Mesmo status que `deriveCustomerSummary` deriva, a partir das flags que o SQL
 * devolve. A ordem importa e é a mesma do original: negociação vence "ativo", e
 * quem tem título mas nenhum aberto está quitado.
 */
function toSummary(row: CustomerStatsRow) {
  const status: CustomerDerivedStatus = row.temNegociacao
    ? 'em_negociacao'
    : row.temAtivo
      ? row.temVencido
        ? 'ativo'
        : 'em_dia'
      : row.temTitulo
        ? 'quitado'
        : 'inativo';
  return {
    status,
    openAmount: Number(row.openAmount),
    oldestOverdueDueDate: row.oldestOverdueDueDate ? new Date(row.oldestOverdueDueDate) : null,
  };
}

interface RecoveryRecord {
  amountRecovered: any;
  updatedAt: Date;
}

function sumRecoveredInMonth(negotiations: RecoveryRecord[], month: number, year: number): number {
  return negotiations
    .filter((n) => n.amountRecovered != null && n.updatedAt.getMonth() === month && n.updatedAt.getFullYear() === year)
    .reduce((sum, n) => sum + Number(n.amountRecovered), 0);
}

/**
 * Agrega os KPIs/gráficos do dashboard direto no banco (contagem/soma sobre
 * TODA a base, não uma página) — antes o frontend buscava uma página de
 * clientes (capada em 100 pelo controller) e somava só aquilo, subestimando
 * tanto a contagem quanto o valor em atraso.
 *
 * Desde 22/09/2026 a soma por cliente também é feita no banco
 * (`findStatsAggregated`). Antes vinham TODAS as parcelas para somar aqui:
 * 9.696 clientes, 90.374 parcelas, 7,6 MB e 5,6 s para produzir seis números e
 * um gráfico. Agora é uma linha por cliente, 1,65 MB e 1,4 s. O cálculo de
 * multa e juros passou a existir em dois lugares — `customer-summary.ts` e
 * `customer-stats.sql.ts` — e `scripts/comparar-dashboard.js` confronta os dois
 * sobre a base inteira.
 */
@Injectable()
export class GetDashboardStatsUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly cache: SharedCacheService,
    private readonly settingsRepository: SettingsRepository,
  ) { }

  execute(createdById?: string) {
    return this.cache.getOrSet(`dashboard-stats:${createdById ?? 'all'}`, CACHE_TTL_MS, () => this.compute(createdById));
  }

  private async compute(createdById?: string) {
    const now = new Date();
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    // As configurações vêm primeiro, sozinhas: a consulta de estatísticas
    // precisa das faixas de juros para montar a expressão SQL. É uma tabela de
    // 8 linhas — a ida a mais custa menos que os 7,6 MB que ela evita.
    const settings = await this.settingsRepository.findAll();
    const lateFeeConfig = resolveLateFeeConfig(toSettingsMap(settings));

    const [statsRows, negotiations] = await Promise.all([
      // `now` é o MESMO instante usado no resto do cálculo: os juros dependem
      // dele, e duas leituras do relógio dariam centavos diferentes.
      this.customersRepository.findStatsAggregated(lateFeeConfig, now, createdById),
      this.negotiationsRepository.findForStats(createdById, sixMonthsAgo),
    ]);

    const summaries = statsRows.map(toSummary);
    const activeSummaries = summaries.filter((s) => ACTIVE_CUSTOMER_STATUSES.includes(s.status));

    const totalOpenAmount = activeSummaries.reduce((sum, s) => sum + s.openAmount, 0);
    const activeNegotiations = negotiations.filter((n) => ACTIVE_NEGOTIATION_STATUSES.has(n.status as string)).length;

    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const recoveredThisMonth = sumRecoveredInMonth(negotiations, now.getMonth(), now.getFullYear());
    const recoveredLastMonth = sumRecoveredInMonth(negotiations, lastMonthDate.getMonth(), lastMonthDate.getFullYear());
    const recoveryGrowth =
      recoveredLastMonth > 0 ? ((recoveredThisMonth - recoveredLastMonth) / recoveredLastMonth) * 100 : 0;

    const chartData = [];
    for (let i = 5; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthName = date.toLocaleDateString('pt-BR', { month: 'short' });
      const monthYear = `${monthName}/${date.getFullYear().toString().slice(-2)}`;

      const monthDebt = activeSummaries
        .filter((s) => !s.oldestOverdueDueDate || s.oldestOverdueDueDate <= date)
        .reduce((sum, s) => sum + s.openAmount, 0);
      const monthRecovered = sumRecoveredInMonth(negotiations, date.getMonth(), date.getFullYear());

      chartData.push({ month: monthYear, inadimplencia: monthDebt / 1000, recuperado: monthRecovered / 1000 });
    }

    const statusCounts: Record<CustomerDerivedStatus, number> = { ativo: 0, em_dia: 0, em_negociacao: 0, quitado: 0, inativo: 0 };
    summaries.forEach((s) => { statusCounts[s.status]++; });
    const statusDistribution = STATUS_ORDER.map((status) => ({
      name: STATUS_LABELS[status].name,
      value: statusCounts[status],
      color: STATUS_LABELS[status].color,
    }));

    return {
      kpis: {
        totalCustomers: activeSummaries.length,
        totalOpenAmount,
        activeNegotiations,
        recoveredThisMonth,
        recoveredLastMonth,
        recoveryGrowth,
      },
      chartData,
      statusDistribution,
    };
  }
}
