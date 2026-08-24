import {
  canCancelCharge,
  canRegisterAttempt,
  chargeStatusForAttempt,
  isChargeIdempotencyReusable,
  isManuallyConfirmableCharge,
  redactChargeMetadata,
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

describe('redactChargeMetadata', () => {
  it('remove só o cardToken, preservando os demais campos', () => {
    expect(redactChargeMetadata({ totalCycles: 3, cycleIndex: 1, cardToken: 'token-abc' })).toEqual({
      totalCycles: 3,
      cycleIndex: 1,
    });
  });

  it('devolve a metadata sem alteração quando não há cardToken', () => {
    expect(redactChargeMetadata({ description: 'boleto' })).toEqual({ description: 'boleto' });
  });

  it.each([null, undefined])('devolve %s sem lançar erro', (value) => {
    expect(redactChargeMetadata(value)).toBe(value);
  });
});

describe('isManuallyConfirmableCharge', () => {
  it('retorna true para gateway=MANUAL', () => {
    expect(isManuallyConfirmableCharge({ gateway: 'MANUAL', metadata: null })).toBe(true);
  });

  it('retorna true para gateway=CIELO com metadata.manual=true (recorrente manual)', () => {
    expect(
      isManuallyConfirmableCharge({ gateway: 'CIELO', metadata: { cycleIndex: 1, totalCycles: 3, manual: true } }),
    ).toBe(true);
  });

  it('retorna false para gateway=CIELO sem metadata.manual (recorrente automático/parcelado)', () => {
    expect(isManuallyConfirmableCharge({ gateway: 'CIELO', metadata: { cycleIndex: 1, totalCycles: 3 } })).toBe(false);
    expect(isManuallyConfirmableCharge({ gateway: 'CIELO', metadata: null })).toBe(false);
  });

  it('retorna false para outros gateways (ASAAS, PAYPAL)', () => {
    expect(isManuallyConfirmableCharge({ gateway: 'ASAAS', metadata: null })).toBe(false);
    expect(isManuallyConfirmableCharge({ gateway: 'PAYPAL', metadata: null })).toBe(false);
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
