import {
  canCancelCharge,
  canRegisterAttempt,
  chargeStatusForAttempt,
  isChargeIdempotencyReusable,
} from './charge-rules';

describe('canCancelCharge', () => {
  it.each([
    ['PENDING', true],
    ['PROCESSING', true],
    ['FAILED', true],
    ['EXPIRED', true],
    ['CONFIRMED', false],
    ['CANCELLED', false],
    ['REFUNDED', false],
  ] as const)('retorna %s para status %s', (status, expected) => {
    expect(canCancelCharge(status)).toBe(expected);
  });
});

describe('canRegisterAttempt', () => {
  it.each([
    ['PENDING', true],
    ['PROCESSING', true],
    ['CONFIRMED', false],
    ['CANCELLED', false],
    ['FAILED', false],
    ['REFUNDED', false],
    ['EXPIRED', false],
  ] as const)('retorna %s para status %s', (status, expected) => {
    expect(canRegisterAttempt(status)).toBe(expected);
  });
});

describe('isChargeIdempotencyReusable', () => {
  it.each([
    ['PENDING', true],
    ['PROCESSING', true],
    ['CONFIRMED', true],
    ['REFUNDED', true],
    ['CANCELLED', false],
    ['EXPIRED', false],
    ['FAILED', false],
  ] as const)('retorna %s para status %s', (status, expected) => {
    expect(isChargeIdempotencyReusable(status)).toBe(expected);
  });
});

describe('chargeStatusForAttempt', () => {
  it.each([
    ['SUCCEEDED', 'CONFIRMED'],
    ['ERROR', 'FAILED'],
    ['TIMEOUT', 'PENDING'],
    ['REJECTED', 'PENDING'],
  ] as const)('mapeia tentativa %s para status de cobrança %s', (attemptStatus, expected) => {
    expect(chargeStatusForAttempt(attemptStatus)).toBe(expected);
  });
});
