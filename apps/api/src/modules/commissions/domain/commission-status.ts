export enum CommissionStatus {
  PENDING = 'pending',
  PAID = 'paid',
  CANCELLED = 'cancelled',
}

export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  [CommissionStatus.PENDING]: 'Pendente',
  [CommissionStatus.PAID]: 'Pago',
  [CommissionStatus.CANCELLED]: 'Cancelado',
};

export const PAYABLE_STATUSES = [CommissionStatus.PENDING];
