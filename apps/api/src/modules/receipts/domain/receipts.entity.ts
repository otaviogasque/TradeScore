export const RECEIPT_STATUS_FROM_PRISMA: Record<string, string> = {
  PENDING: 'pendente',
  VALIDATED: 'validado',
  REJECTED: 'rejeitado',
};

export const RECEIPT_STATUS_TO_PRISMA: Record<string, string> = {
  pendente: 'PENDING',
  validado: 'VALIDATED',
  rejeitado: 'REJECTED',
};

export function toReceiptResponse(receipt: any) {
  return {
    ...receipt,
    status: RECEIPT_STATUS_FROM_PRISMA[receipt.status] ?? receipt.status,
  };
}
