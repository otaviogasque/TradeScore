import { mapPaypalOrderStatusToChargeStatus, mapPaypalSubscriptionStatusToChargeStatus } from './paypal-status-mapping';

describe('mapPaypalOrderStatusToChargeStatus', () => {
  it.each([
    ['COMPLETED', 'CONFIRMED'],
    ['VOIDED', 'CANCELLED'],
    ['APPROVED', 'PROCESSING'],
    ['PAYER_ACTION_REQUIRED', 'PROCESSING'],
    ['CREATED', 'PENDING'],
    ['SAVED', 'PENDING'],
    ['ALGO_DESCONHECIDO', 'FAILED'],
  ])('mapeia %s para %s', (input, expected) => {
    expect(mapPaypalOrderStatusToChargeStatus(input)).toBe(expected);
  });
});

describe('mapPaypalSubscriptionStatusToChargeStatus', () => {
  it.each([
    ['ACTIVE', 'CONFIRMED'],
    ['CANCELLED', 'CANCELLED'],
    ['EXPIRED', 'EXPIRED'],
    ['SUSPENDED', 'FAILED'],
    ['APPROVAL_PENDING', 'PENDING'],
  ])('mapeia %s para %s', (input, expected) => {
    expect(mapPaypalSubscriptionStatusToChargeStatus(input)).toBe(expected);
  });
});
