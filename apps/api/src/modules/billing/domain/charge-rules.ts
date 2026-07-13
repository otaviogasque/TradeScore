import { ChargeStatus, PaymentAttemptStatus } from '@prisma/client';

const NON_CANCELLABLE_CHARGE_STATUSES: ChargeStatus[] = ['CONFIRMED', 'CANCELLED', 'REFUNDED'];
const TERMINAL_CHARGE_STATUSES: ChargeStatus[] = ['CONFIRMED', 'CANCELLED', 'FAILED', 'REFUNDED', 'EXPIRED'];

export function canCancelCharge(status: ChargeStatus): boolean {
  return !NON_CANCELLABLE_CHARGE_STATUSES.includes(status);
}

export function canRegisterAttempt(status: ChargeStatus): boolean {
  return !TERMINAL_CHARGE_STATUSES.includes(status);
}

export function chargeStatusForAttempt(status: PaymentAttemptStatus): ChargeStatus {
  switch (status) {
    case 'SUCCEEDED':
      return 'CONFIRMED';
    case 'ERROR':
      return 'FAILED';
    case 'TIMEOUT':
    case 'REJECTED':
      return 'PENDING';
  }
}
