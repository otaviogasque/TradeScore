/**
 * Devolução TradeScore → BigQuery: o que a operação apurou sobre uma dívida
 * volta para a origem que a alimentou.
 *
 * O destino NÃO é a própria `inadimplentes`. Toda a tabela é recriada a cada
 * carga do ETL a montante — todas as linhas compartilham o mesmo
 * `_carregado_em` —, então qualquer coluna de status escrita ali seria apagada
 * na recarga seguinte. Gravamos numa tabela própria, append-only, e uma view no
 * BigQuery junta as duas para quem consulta ver uma `inadimplentes` enriquecida.
 */

export const TRADESCORE_STATUS_DATASET = 'Financeiro';
export const TRADESCORE_STATUS_TABLE = 'tradescore_status';

/**
 * Uma linha do que devolvemos. O grão é a PARCELA DA ORIGEM, identificada pela
 * coluna `id` da `inadimplentes` — a mesma que o ledger de sincronização guarda
 * em `sync_source_records.externalId`. A view do BigQuery junta por ela.
 *
 * Por que `id` e não `real_id` (que foi a chave até 23/09/2026): o `real_id` é
 * reatribuído pela origem entre um export e outro — medido, só 43% das parcelas
 * mantêm o mesmo `real_id` entre duas cargas, contra 99% do `id`. Uma devolução
 * presa ao `real_id` "migraria" para outra parcela na recarga seguinte do ETL.
 *
 * E houve um período em que os dois lados discordaram: o sync passou a guardar o
 * `id` no ledger (21/09), mas esta linha continuou chamando o campo de `real_id`
 * e a view juntava por `i.real_id`. Medido sobre 90.467 parcelas, 20,5% das
 * devoluções teriam colado o status no devedor ERRADO — `id` e `real_id` são
 * números na mesma faixa e colidem. Nada chegou a ser enviado. O nome da coluna
 * agora diz qual chave é, para que isso não se repita em silêncio.
 */
export interface TradeScoreStatusRow {
  source_id: string;
  customer_name: string | null;
  customer_email: string | null;
  negotiation_id: string;
  negotiation_status: string;
  discount_approval_status: string | null;
  original_amount: number | null;
  proposed_amount: number | null;
  discount_amount: number | null;
  amount_recovered: number | null;
  remaining_balance: number | null;
  planned_installments: number | null;
  negotiation_updated_at: string;
  exported_at: string;
}

/** Estado da negociação no instante do evento, já resolvido pelo repositório. */
export interface NegotiationStatusSnapshot {
  negotiationId: string;
  customerName: string | null;
  customerEmail: string | null;
  status: string;
  discountApprovalStatus: string | null;
  originalAmount: unknown;
  proposedAmount: unknown;
  discountAmount: unknown;
  amountRecovered: unknown;
  remainingBalance: unknown;
  plannedInstallments: number | null;
  updatedAt: Date | string;
  /** `id` da origem (`inadimplentes.id`) de cada parcela coberta pela negociação. */
  sourceIds: string[];
}

/**
 * Decimal do Prisma não é number — chega como objeto com toString(). Enviar o
 * objeto direto faria o BigQuery gravar `null` ou rejeitar a linha, então a
 * conversão é explícita.
 */
function toNumber(value: unknown): number | null {
  if (value == null) return null;
  const parsed = typeof value === 'number' ? value : Number(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/**
 * Expande o snapshot em uma linha por parcela coberta. Uma negociação cobre N
 * parcelas e a `inadimplentes` tem uma linha por parcela — devolver no grão da
 * negociação obrigaria quem consulta a fazer o fan-out do lado do BigQuery.
 *
 * `exportedAt` é injetado em vez de lido do relógio para a função permanecer
 * pura (e o teste, determinístico).
 */
export function buildStatusRows(
  snapshot: NegotiationStatusSnapshot,
  exportedAt: Date,
): TradeScoreStatusRow[] {
  const exported = exportedAt.toISOString();
  const updated = toIso(snapshot.updatedAt);

  // Parcela sem id de origem não veio do BigQuery (foi criada à mão no
  // TradeScore): devolver não teria com o que casar na view. Duplicatas viram
  // uma linha só.
  const sourceIds = [...new Set(snapshot.sourceIds.filter((id) => id && id.trim().length > 0))];

  return sourceIds.map((sourceId) => ({
    source_id: sourceId,
    customer_name: snapshot.customerName,
    customer_email: snapshot.customerEmail,
    negotiation_id: snapshot.negotiationId,
    negotiation_status: snapshot.status,
    discount_approval_status: snapshot.discountApprovalStatus,
    original_amount: toNumber(snapshot.originalAmount),
    proposed_amount: toNumber(snapshot.proposedAmount),
    discount_amount: toNumber(snapshot.discountAmount),
    amount_recovered: toNumber(snapshot.amountRecovered),
    remaining_balance: toNumber(snapshot.remainingBalance),
    planned_installments: snapshot.plannedInstallments,
    negotiation_updated_at: updated,
    exported_at: exported,
  }));
}
