import { PaymentStatus, CONFIRMABLE_STATUSES } from './payment-status';

export function canConfirmPayment(currentStatus: PaymentStatus): boolean {
  return CONFIRMABLE_STATUSES.includes(currentStatus);
}

export function isPaymentLinkExpired(expiresAt: Date | null): boolean {
  if (!expiresAt) return false;
  return new Date() > expiresAt;
}

export function validatePaymentAmount(amount: number): string[] {
  const errors: string[] = [];
  if (amount <= 0) errors.push('Valor do pagamento deve ser maior que zero');
  return errors;
}

export function calculateDefaultExpiration(daysFromNow = 7): Date {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return date;
}
