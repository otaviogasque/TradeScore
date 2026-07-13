import { ChargeStatus, PaymentAttemptStatus } from '@prisma/client';

const NON_CANCELLABLE_CHARGE_STATUSES: ChargeStatus[] = ['CONFIRMED', 'CANCELLED', 'REFUNDED'];
const TERMINAL_CHARGE_STATUSES: ChargeStatus[] = ['CONFIRMED', 'CANCELLED', 'FAILED', 'REFUNDED', 'EXPIRED'];
// Só cobranças encerradas por cancelamento, expiração ou falha liberam uma nova
// tentativa sob a mesma idempotencyKey — CONFIRMED/REFUNDED continuam bloqueando reuso.
const IDEMPOTENCY_ALLOWS_NEW_CHARGE_STATUSES: ChargeStatus[] = ['CANCELLED', 'EXPIRED', 'FAILED'];

export function canCancelCharge(status: ChargeStatus): boolean {
  return !NON_CANCELLABLE_CHARGE_STATUSES.includes(status);
}

export function isChargeIdempotencyReusable(status: ChargeStatus): boolean {
  return !IDEMPOTENCY_ALLOWS_NEW_CHARGE_STATUSES.includes(status);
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
