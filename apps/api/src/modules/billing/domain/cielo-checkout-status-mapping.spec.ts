import { mapCieloCheckoutStatusToChargeStatus } from './cielo-checkout-status-mapping';

describe('mapCieloCheckoutStatusToChargeStatus', () => {
  it.each([
    ['Paid', 'CONFIRMED'],
    ['Denied', 'FAILED'],
    ['NotFinalized', 'FAILED'],
    ['Expired', 'EXPIRED'],
    ['Voided', 'CANCELLED'],
    ['Pending', 'PENDING'],
    ['Authorized', 'PROCESSING'],
    ['AuthorizedIdPayPending', 'PROCESSING'],
  ])('mapeia %s para %s', (input, expected) => {
    expect(mapCieloCheckoutStatusToChargeStatus(input)).toBe(expected);
  });

  it('mapeia status desconhecido para PROCESSING (nunca falha silenciosamente pra um estado final)', () => {
    expect(mapCieloCheckoutStatusToChargeStatus('AlgumStatusNovoQueAindaNaoExiste')).toBe('PROCESSING');
  });
});
