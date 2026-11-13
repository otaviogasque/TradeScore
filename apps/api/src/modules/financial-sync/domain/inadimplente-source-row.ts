export const BIGQUERY_INADIMPLENTES_SOURCE = 'bigquery_inadimplentes';

/**
 * Formato normalizado (JSON-safe) de uma linha de
 * leads-ts.Financeiro.inadimplentes — já sem os wrappers BigQueryDate/
 * BigQueryTimestamp do SDK. Também é o que persistimos em rawPayload no
 * ledger (SyncSourceRecord), para manter fidelidade com a origem.
 */
export interface InadimplenteSourceRow {
  id: string;
  realId: string | null;
  dueDate: string | null;
  daysOverdue: number | null;
  customerName: string | null;
  description: string | null;
  paymentMethod: string | null;
  costCenter: string | null;
  unit: string | null;
  installmentNumber: string | null;
  totalInstallments: string | null;
  amount: number | null;
  amountCents: number | null;
  isWrittenOff: number | null;
  profile: string | null;
  email: string | null;
  phone: string | null;
  loadedAt: string | null;
  /**
   * Só vem de `parcelas_recebimento` (coluna `pago`) e só quando a importação do
   * histórico pago está ligada (FINANCIAL_SYNC_IMPORT_PAID_HISTORY) — ver
   * BigQueryInadimplentesAdapter.fetchUpcomingForDebtors. Ausente = não paga.
   */
  paid?: boolean | null;
  /**
   * Cliente do banco a que a linha pertence, quando a identidade veio do NOME
   * (attachByStudentName) — aluno sem e-mail nem telefone não teria como ser
   * reencontrado por findByIdentity. Ausente nas linhas de `inadimplentes`.
   */
  customerId?: string | null;
}
