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
}
