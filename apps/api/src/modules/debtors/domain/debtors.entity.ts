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

export function toDebtorResponse(debtor: any) {
  return {
    ...debtor,
    status: DEBTOR_STATUS_FROM_PRISMA[debtor.status] ?? debtor.status,
    debtAmount: debtor.debtAmount != null ? Number(debtor.debtAmount) : null,
  };
}
