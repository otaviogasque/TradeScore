import { mapAsaasStatusToChargeStatus } from './asaas-status-mapping';

describe('mapAsaasStatusToChargeStatus', () => {
  it.each([
    ['RECEIVED', 'CONFIRMED'],
    ['CONFIRMED', 'CONFIRMED'],
    ['RECEIVED_IN_CASH', 'CONFIRMED'],
    ['OVERDUE', 'EXPIRED'],
    ['REFUNDED', 'REFUNDED'],
    ['PENDING', 'PENDING'],
    ['AWAITING_RISK_ANALYSIS', 'PROCESSING'],
    ['CHARGEBACK_REQUESTED', 'PROCESSING'],
    ['DUNNING_REQUESTED', 'PROCESSING'],
  ])('mapeia status Asaas %s para %s', (asaasStatus, expected) => {
    expect(mapAsaasStatusToChargeStatus(asaasStatus)).toBe(expected);
  });
});
