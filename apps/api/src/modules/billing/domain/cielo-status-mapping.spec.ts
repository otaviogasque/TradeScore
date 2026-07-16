import { mapCieloStatusToChargeStatus } from './cielo-status-mapping';

describe('mapCieloStatusToChargeStatus', () => {
  it.each([
    [2, 'CONFIRMED'],
    [3, 'FAILED'],
    [13, 'FAILED'],
    [10, 'CANCELLED'],
    [11, 'REFUNDED'],
    [12, 'PENDING'],
    [20, 'PENDING'],
    [0, 'PROCESSING'],
    [1, 'PROCESSING'],
  ])('mapeia o status Cielo %i para %s', (cieloStatus, expected) => {
    expect(mapCieloStatusToChargeStatus(cieloStatus)).toBe(expected);
  });
});
