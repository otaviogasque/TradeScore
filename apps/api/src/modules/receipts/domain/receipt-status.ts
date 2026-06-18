export enum ReceiptStatus {
  PENDING = 'PENDING',
  VALIDATED = 'VALIDATED',
  REJECTED = 'REJECTED',
}

export const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  [ReceiptStatus.PENDING]: 'Pendente',
  [ReceiptStatus.VALIDATED]: 'Validado',
  [ReceiptStatus.REJECTED]: 'Rejeitado',
};

export const REVIEWABLE_STATUSES: ReceiptStatus[] = [ReceiptStatus.PENDING];

export function canReviewReceipt(currentStatus: ReceiptStatus): boolean {
  return REVIEWABLE_STATUSES.includes(currentStatus);
}
