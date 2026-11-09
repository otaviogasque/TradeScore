import { Injectable } from '@nestjs/common';
import { BigQueryService } from '../../../infra/bigquery/bigquery.service';
import { InadimplenteSourceRow } from '../domain/inadimplente-source-row';

const TABLE = 'leads-ts.Financeiro.inadimplentes';
const PARCELAS_TABLE = 'leads-ts.Financeiro.parcelas_recebimento';

// Normalização dos atributos da dívida, igual a debtAttributesKeyFor
// (upcoming-installments.ts): o JOIN filtra no BigQuery e o casamento fino é
// refeito em código.
const n = (col: string) => `lower(trim(ifnull(cast(${col} as string), '')))`;

/** Parcela que a origem dá como paga: o id dela e o valor que consta lá. */
export interface PaidAtSource {
  externalId: string;
  /** Valor da linha na origem, em reais. null quando a origem não informa. */
  amount: number | null;
}

export interface UpcomingInstallmentsFetch {
  /** Não pagas e com vencimento futuro, das dívidas que estão em `inadimplentes`. */
  upcoming: InadimplenteSourceRow[];
  /**
   * Parcelas já pagas das mesmas dívidas, com `paid: true`, para o histórico do
   * aluno. Vazio a menos que `includePaidHistory` seja pedido.
   */
  paidHistory: InadimplenteSourceRow[];
}

export interface FetchUpcomingOptions {
  /**
   * Traz também as parcelas pagas das dívidas em atraso, como linhas completas,
   * para o histórico do aluno. Desligado por padrão: aumenta o volume da carga,
   * que já roda perto do limite de tempo da função na Vercel.
   */
  includePaidHistory?: boolean;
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
  async fetchUpcomingForDebtors(options: FetchUpcomingOptions = {}): Promise<UpcomingInstallmentsFetch> {
    const { includePaidHistory = false } = options;
    // A baixa das pagas NÃO sai daqui (ver fetchPaidAtSource): só o histórico
    // pago, quando pedido, precisa das linhas pagas destas dívidas.
    const filtroPagas = includePaidHistory ? 'p.pago' : 'FALSE';
    const client = this.bigQueryService.getClient();
    const [rows] = await client.query({
      query: `
        WITH devedores AS (
          SELECT DISTINCT ${n('descricao')} d, ${n('centro_custo')} cc,
                 ${n('unidade')} u, ${n('parcelas_total')} t
          FROM \`${TABLE}\`
        )
        SELECT p.id, p.real_id, p.data_vencimento, p.cliente, p.descricao, p.forma_recebimento,
               p.centro_custo, p.unidade, p.parcela, p.parcelas_total, p.valor, p.valor_cents,
               p.profile, p.pago, p._carregado_em
        FROM \`${PARCELAS_TABLE}\` p
        -- Sem o cliente: o nome é gravado diferente nas duas tabelas depois de
        -- uma renegociação (ver debtAttributesKeyFor).
        JOIN devedores dv
          ON ${n('p.descricao')} = dv.d AND ${n('p.centro_custo')} = dv.cc
         AND ${n('p.unidade')} = dv.u AND ${n('p.parcelas_total')} = dv.t
        WHERE (NOT p.pago AND p.data_vencimento > CURRENT_DATE())
           OR ${filtroPagas}
      `,
    });

    const upcoming: InadimplenteSourceRow[] = [];
    const paidHistory: InadimplenteSourceRow[] = [];
    for (const row of rows as any[]) {
      if (row.pago) {
        if (includePaidHistory) {
          paidHistory.push({
            ...this.normalize(row),
            daysOverdue: 0,
            isWrittenOff: null,
            email: null,
            phone: null,
            paid: true,
          });
        }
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
    return { upcoming, paidHistory };
  }

  /**
   * Toda parcela que a origem dá como paga, só id e valor — para dar baixa nas
   * que ainda estão em aberto aqui (SyncSourceRecordsRepository.markPaidAtSource).
   *
   * Sem JOIN com `inadimplentes`, de propósito. Até 09/11/2026 as pagas vinham
   * de fetchUpcomingForDebtors, presas aos atributos de uma dívida AINDA em
   * atraso. Só que o financeiro edita a linha ao registrar o pagamento (anota o
   * nome: "<aluno> - pgto parcela 10-09-2026"; troca a forma para transferência)
   * e o aluno que quita sai de `inadimplentes`: a linha paga nunca mais casava, e
   * a parcela ficava OVERDUE para sempre. Medido em 09/11/2026: 2.225 parcelas
   * abertas aqui já pagas na origem, 1.792 delas com o mesmo valor (R$ 1,72 mi).
   *
   * O casamento é pelo `id`, a chave estável do ledger (ver externalIdFor).
   * ~124 mil linhas, ~8 s.
   */
  async fetchPaidAtSource(): Promise<PaidAtSource[]> {
    const client = this.bigQueryService.getClient();
    const [rows] = await client.query({
      query: `SELECT id, real_id, valor, valor_cents FROM \`${PARCELAS_TABLE}\` WHERE pago`,
    });
    const paid: PaidAtSource[] = [];
    for (const row of rows as any[]) {
      const id = extractValue(row.id) ?? extractValue(row.real_id);
      if (!id) continue;
      const cents = extractNumber(row.valor_cents);
      const reais = extractNumber(row.valor);
      paid.push({ externalId: String(id), amount: cents != null ? cents / 100 : reais });
    }
    return paid;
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
