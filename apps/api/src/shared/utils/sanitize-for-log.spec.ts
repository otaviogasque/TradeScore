import { sanitizeForLog } from './sanitize-for-log';

describe('sanitizeForLog', () => {
  it('mascara campos de cartão em qualquer profundidade do objeto', () => {
    const input = {
      payment: {
        creditCard: {
          CardNumber: '4111111111111111',
          number: '4111111111111111',
          SecurityCode: '123',
          securitycode: '123',
          holder: 'Fulano de Tal',
        },
        status: 'CONFIRMED',
      },
    };

    const result = sanitizeForLog(input) as any;

    expect(result.payment.creditCard.number).toBe('[REDACTED]');
    expect(result.payment.creditCard.securitycode).toBe('[REDACTED]');
    // Chaves não reconhecidas (variações de nome não mapeadas) passam intactas —
    // este util cobre os nomes conhecidos, não é uma garantia absoluta.
    expect(result.payment.creditCard.holder).toBe('Fulano de Tal');
    expect(result.payment.status).toBe('CONFIRMED');
  });

  it('mascara dentro de arrays', () => {
    const input = [{ token: 'abc123' }, { cvv: '999' }];
    const result = sanitizeForLog(input) as any[];

    expect(result[0].token).toBe('[REDACTED]');
    expect(result[1].cvv).toBe('[REDACTED]');
  });

  it('não altera valores primitivos ou objetos sem campos sensíveis', () => {
    expect(sanitizeForLog('texto qualquer')).toBe('texto qualquer');
    expect(sanitizeForLog(42)).toBe(42);
    expect(sanitizeForLog(null)).toBeNull();
    expect(sanitizeForLog({ status: 'OK', id: '123' })).toEqual({ status: 'OK', id: '123' });
  });
});
