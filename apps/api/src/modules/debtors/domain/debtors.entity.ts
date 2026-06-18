export const DEBTOR_STATUS_TO_PRISMA: Record<string, string> = {
  ativo: 'ACTIVE',
  em_negociacao: 'IN_NEGOTIATION',
  acordado: 'AGREED',
  quitado: 'PAID_OFF',
  inativo: 'INACTIVE',
};

export const DEBTOR_STATUS_FROM_PRISMA: Record<string, string> = {
  ACTIVE: 'ativo',
  IN_NEGOTIATION: 'em_negociacao',
  AGREED: 'acordado',
  PAID_OFF: 'quitado',
  INACTIVE: 'inativo',
};

const toDateString = (value: any): string | null => {
  if (!value) return null;
  return new Date(value).toISOString().split('T')[0];
};

const toNumber = (value: any): number | null => {
  if (value == null) return null;
  return Number(value);
};

export function toDebtorResponse(debtor: any) {
  return {
    ...debtor,
    status: DEBTOR_STATUS_FROM_PRISMA[debtor.status] ?? debtor.status,
    debtAmount: toNumber(debtor.debtAmount),
    debtDate: toDateString(debtor.debtDate),
    originalPurchaseAmount: toNumber(debtor.originalPurchaseAmount),
    purchaseDate: toDateString(debtor.purchaseDate),
    installmentAmount: toNumber(debtor.installmentAmount),
    defaultStartDate: toDateString(debtor.defaultStartDate),
    accruedInterest: toNumber(debtor.accruedInterest),
    penalties: toNumber(debtor.penalties),
  };
}
