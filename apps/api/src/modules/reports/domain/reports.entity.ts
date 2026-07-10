export function toNumber(val: any): number {
  if (val == null) return 0;
  return Number(val);
}

export const FINANCIAL_TITLE_STATUS_FROM_PRISMA: Record<string, string> = {
  OPEN: 'aberto',
  IN_NEGOTIATION: 'em_negociacao',
  PARTIALLY_PAID: 'parcialmente_pago',
  PAID: 'pago',
  WRITTEN_OFF: 'distrato',
  CANCELLED: 'cancelado',
};
