export const PAYMENT_STATUS_TO_PRISMA: Record<string, string> = {
  pendente: 'PENDING',
  pago: 'PAID',
  expirado: 'EXPIRED',
  cancelado: 'CANCELLED',
};

export const PAYMENT_STATUS_FROM_PRISMA: Record<string, string> = {
  PENDING: 'pendente',
  PAID: 'pago',
  EXPIRED: 'expirado',
  CANCELLED: 'cancelado',
};

export function toPaymentResponse(payment: any) {
  const { amount, ...rest } = payment;
  return {
    ...rest,
    valor: amount != null ? Number(amount) : null,
    status: PAYMENT_STATUS_FROM_PRISMA[rest.status] ?? rest.status,
  };
}

export function toPaymentMethodResponse(pm: any) {
  return {
    ...pm,
    minInstallmentValue: pm.minInstallmentValue != null ? Number(pm.minInstallmentValue) : 0,
  };
}
