import { Injectable } from '@nestjs/common';
import { BigQueryService } from '../../../infra/bigquery/bigquery.service';
import { InadimplenteSourceRow } from '../domain/inadimplente-source-row';

const TABLE = 'leads-ts.Financeiro.inadimplentes';
const PARCELAS_TABLE = 'leads-ts.Financeiro.parcelas_recebimento';

// Janela das parcelas PAGAS que a carga traz: o suficiente para pegar a futura
// que foi paga desde a última execução (e com folga para dias sem cron), sem
// trazer as ~200 mil parcelas pagas da história inteira.
const JANELA_PAGAS_DIAS = 120;

// Normalização dos atributos da dívida, igual a debtAttributesKeyFor
// (upcoming-installments.ts): o JOIN filtra no BigQuery e o casamento fino é
// refeito em código.
const n = (col: string) => `lower(trim(ifnull(cast(${col} as string), '')))`;

export interface UpcomingInstallmentsFetch {
  /** Não pagas e com vencimento futuro, das dívidas que estão em `inadimplentes`. */
  upcoming: InadimplenteSourceRow[];
  /** Ids de origem pagos na janela recente — para dar baixa na parcela futura. */
  paidExternalIds: string[];
}

// O SDK do BigQuery devolve DATE/TIMESTAMP como wrappers (BigQueryDate,
// BigQueryTimestamp) com uma propriedade `.value` — normalizamos aqui para
// que o resto do módulo (mapper, strategy, ledger) só veja valores planos.
function extractValue(value: any): string | null {
  if (value == null) return null;
  if (typeof value === 'object' && 'value' in value) return value.value;
  return value;
}

function extractNumber(value: any): number | null {
  const raw = extractValue(value);
  if (raw == null) return null;
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

@Injectable()
export class BigQueryInadimplentesAdapter {
  constructor(private readonly bigQueryService: BigQueryService) {}

  async fetchAll(): Promise<InadimplenteSourceRow[]> {
    const client = this.bigQueryService.getClient();
    const [rows] = await client.query({
      query: `
        SELECT
          id, real_id, data_vencimento, dias_atraso, cliente, descricao,
          forma_recebimento, centro_custo, unidade, parcela, parcelas_total,
          valor, valor_cents, eh_distrato, profile, email, telefone, _carregado_em
        FROM \`${TABLE}\`
      `,
    });
    return rows.map((row: any) => this.normalize(row));
  }

  /**
   * Parcelas futuras das dívidas em atraso (ver upcoming-installments.ts).
   *
   * O JOIN com `inadimplentes` é feito aqui no BigQuery, de propósito: a tabela
   * tem 223 mil parcelas e o sync roda perto do limite de tempo da função na
   * Vercel. Filtrado, volta ~11 mil linhas em ~3 s (medido em 05/10/2026).
   */
  async fetchUpcomingForDebtors(): Promise<UpcomingInstallmentsFetch> {
    const client = this.bigQueryService.getClient();
    const [rows] = await client.query({
      query: `
        WITH devedores AS (
          SELECT DISTINCT ${n('cliente')} c, ${n('descricao')} d, ${n('centro_custo')} cc,
                 ${n('unidade')} u, ${n('parcelas_total')} t
          FROM \`${TABLE}\`
        )
        SELECT p.id, p.real_id, p.data_vencimento, p.cliente, p.descricao, p.forma_recebimento,
               p.centro_custo, p.unidade, p.parcela, p.parcelas_total, p.valor, p.valor_cents,
               p.profile, p.pago, p._carregado_em
        FROM \`${PARCELAS_TABLE}\` p
        JOIN devedores dv
          ON ${n('p.cliente')} = dv.c AND ${n('p.descricao')} = dv.d AND ${n('p.centro_custo')} = dv.cc
         AND ${n('p.unidade')} = dv.u AND ${n('p.parcelas_total')} = dv.t
        WHERE (NOT p.pago AND p.data_vencimento > CURRENT_DATE())
           OR (p.pago AND p.data_vencimento >= DATE_SUB(CURRENT_DATE(), INTERVAL ${JANELA_PAGAS_DIAS} DAY))
      `,
    });

    const upcoming: InadimplenteSourceRow[] = [];
    const paidExternalIds: string[] = [];
    for (const row of rows as any[]) {
      if (row.pago) {
        const id = extractValue(row.id) ?? extractValue(row.real_id);
        if (id) paidExternalIds.push(String(id));
      } else {
        upcoming.push({
          ...this.normalize(row),
          // A tabela não tem estes campos; a identidade vem da dívida vencida.
          daysOverdue: 0,
          isWrittenOff: null,
          email: null,
          phone: null,
        });
      }
    }
    return { upcoming, paidExternalIds };
  }

  private normalize(row: any): InadimplenteSourceRow {
    return {
      id: extractValue(row.id) ?? '',
      realId: extractValue(row.real_id),
      dueDate: extractValue(row.data_vencimento),
      daysOverdue: extractNumber(row.dias_atraso),
      customerName: extractValue(row.cliente),
      description: extractValue(row.descricao),
      paymentMethod: extractValue(row.forma_recebimento),
      costCenter: extractValue(row.centro_custo),
      unit: extractValue(row.unidade),
      installmentNumber: extractValue(row.parcela),
      totalInstallments: extractValue(row.parcelas_total),
      amount: extractNumber(row.valor),
      amountCents: extractNumber(row.valor_cents),
      isWrittenOff: extractNumber(row.eh_distrato),
      profile: extractValue(row.profile),
      email: extractValue(row.email),
      phone: extractValue(row.telefone),
      loadedAt: extractValue(row._carregado_em),
    };
  }
}
