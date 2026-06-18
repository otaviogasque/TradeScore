export enum PaymentStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  [PaymentStatus.PENDING]: 'Pendente',
  [PaymentStatus.PAID]: 'Pago',
  [PaymentStatus.EXPIRED]: 'Expirado',
  [PaymentStatus.CANCELLED]: 'Cancelado',
};

export const CONFIRMABLE_STATUSES: PaymentStatus[] = [PaymentStatus.PENDING];
