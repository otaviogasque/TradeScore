import { boletoReleaseBlocker, isDeferrableBoleto, isDiscountedSettlement, isDownPaymentPaid } from './renegotiation-flow';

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

    it('quitação com desconto não espera o termo', () => {
      const quitacao = { termStatus: 'PENDING', plannedInstallments: 1, originalAmount: 1000, proposedAmount: 800, discountAmount: 200 };
      expect(boletoReleaseBlocker(quitacao, [{ ...boleto, installments: 1 }])).toBeNull();
    });

    it('renegociação parcelada com desconto continua esperando o termo', () => {
      const parcelada = { termStatus: 'PENDING', plannedInstallments: 6, originalAmount: 1000, proposedAmount: 800, discountAmount: 200 };
      expect(boletoReleaseBlocker(parcelada, [{ ...boleto, installments: 6 }])).toMatch(/termo/);
    });
  });

  describe('isDiscountedSettlement', () => {
    const base = { plannedInstallments: 1, originalAmount: 1000, proposedAmount: 800, discountAmount: 200 };

    it('parcela única com desconto é quitação', () => {
      expect(isDiscountedSettlement(base)).toBe(true);
      expect(isDiscountedSettlement(base, [{ isDownPayment: false, installments: 1, status: 'GENERATED' }])).toBe(true);
    });

    it('reconhece o desconto pela diferença de valores quando discountAmount não veio', () => {
      expect(isDiscountedSettlement({ ...base, discountAmount: null })).toBe(true);
      expect(isDiscountedSettlement({ ...base, discountAmount: '0', proposedAmount: '1000.00', originalAmount: '1000.00' })).toBe(false);
    });

    it('sem desconto não é quitação com desconto', () => {
      expect(isDiscountedSettlement({ ...base, proposedAmount: 1000, discountAmount: 0 })).toBe(false);
    });

    it('parcelado não é quitação', () => {
      expect(isDiscountedSettlement({ ...base, plannedInstallments: 2 })).toBe(false);
    });

    it('confere o formato real das cobranças: entrada ou mais de uma parcela tiram da quitação', () => {
      expect(isDiscountedSettlement(base, [{ isDownPayment: true, installments: 1 }])).toBe(false);
      expect(isDiscountedSettlement(base, [{ isDownPayment: false, installments: 3 }])).toBe(false);
      expect(
        isDiscountedSettlement(base, [
          { isDownPayment: false, installments: 1 },
          { isDownPayment: false, installments: 1 },
        ]),
      ).toBe(false);
    });

    it('plano que falhou não conta no formato (nova tentativa grava outro ao lado)', () => {
      expect(
        isDiscountedSettlement(base, [
          { isDownPayment: false, installments: 1, status: 'FAILED' },
          { isDownPayment: false, installments: 1, status: 'GENERATED' },
        ]),
      ).toBe(true);
    });
  });
});
