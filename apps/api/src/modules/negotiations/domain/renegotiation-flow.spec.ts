import { boletoReleaseBlocker, isDeferrableBoleto, isDownPaymentPaid } from './renegotiation-flow';

const entrada = (...status: string[]) => ({
  isDownPayment: true,
  status: 'GENERATED',
  charges: status.map((s) => ({ status: s })),
});
const boleto = { isDownPayment: false, status: 'AWAITING_RELEASE', charges: [] };

describe('renegotiation-flow', () => {
  describe('isDeferrableBoleto', () => {
    it('boleto de gateway que não é entrada espera', () => {
      expect(isDeferrableBoleto({ method: 'BOLETO' })).toBe(true);
      expect(isDeferrableBoleto({ method: 'BOLETO', gateway: 'ASAAS' })).toBe(true);
    });

    it('entrada, boleto manual e outras formas não esperam', () => {
      expect(isDeferrableBoleto({ method: 'BOLETO', isDownPayment: true })).toBe(false);
      expect(isDeferrableBoleto({ method: 'BOLETO', gateway: 'MANUAL' })).toBe(false);
      expect(isDeferrableBoleto({ method: 'PIX' })).toBe(false);
      expect(isDeferrableBoleto({ method: 'CREDIT_CARD' })).toBe(false);
    });
  });

  describe('isDownPaymentPaid', () => {
    it('sem linha de entrada não há o que esperar', () => {
      expect(isDownPaymentPaid([boleto])).toBe(true);
    });

    it('entrada paga = todas as cobranças da entrada confirmadas', () => {
      expect(isDownPaymentPaid([entrada('CONFIRMED'), boleto])).toBe(true);
      expect(isDownPaymentPaid([entrada('CONFIRMED', 'PENDING'), boleto])).toBe(false);
      expect(isDownPaymentPaid([entrada('CONFIRMED'), entrada('PENDING'), boleto])).toBe(false);
    });

    it('entrada que não gerou cobrança conta como não paga', () => {
      expect(isDownPaymentPaid([entrada(), boleto])).toBe(false);
    });

    it('comprovante validado comprova a entrada paga por fora', () => {
      expect(isDownPaymentPaid([entrada('PENDING'), boleto], 1)).toBe(true);
      expect(isDownPaymentPaid([entrada(), boleto], 1)).toBe(true);
    });
  });

  describe('boletoReleaseBlocker', () => {
    it('a entrada vem antes do termo', () => {
      expect(boletoReleaseBlocker({ termStatus: 'OK' }, [entrada('PENDING'), boleto])).toMatch(/entrada/);
    });

    it('entrada paga e termo pendente: espera o termo', () => {
      expect(boletoReleaseBlocker({ termStatus: 'PENDING' }, [entrada('CONFIRMED'), boleto])).toMatch(/termo/);
    });

    it('entrada paga e termo OK: libera', () => {
      expect(boletoReleaseBlocker({ termStatus: 'OK' }, [entrada('CONFIRMED'), boleto])).toBeNull();
    });

    it('entrada comprovada por comprovante validado e termo OK: libera', () => {
      expect(boletoReleaseBlocker({ termStatus: 'OK' }, [entrada('PENDING'), boleto], 1)).toBeNull();
    });
  });
});
