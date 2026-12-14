import {
  advanceAmortizationBrl,
  chargeRecoveryBrl,
  chargeShareBrl,
  isAdvanceable,
  paymentTotalBrl,
  quoteAdvance,
  selectLastCharges,
  AdvanceCandidate,
} from './negotiation-advance';

const hoje = new Date('2026-11-13T15:00:00Z');

const candidata = (id: string, due: string, extra: Partial<AdvanceCandidate> = {}): AdvanceCandidate => ({
  id,
  status: 'PENDING',
  gateway: 'ASAAS',
  dueDate: new Date(due),
  metadata: null,
  isDownPayment: false,
  shareBrl: 100,
  ...extra,
});

describe('negotiation-advance', () => {
  describe('paymentTotalBrl / chargeShareBrl', () => {
    it('pagamento estrangeiro usa o equivalente em R$, proporcional por parcela', () => {
      const payment = { totalAmount: 200, currency: 'USD', totalAmountBrl: 1000 };
      expect(paymentTotalBrl(payment)).toBe(1000);
      expect(chargeShareBrl({ id: 'c', status: 'PENDING', amount: 50 }, payment)).toBe(250);
    });

    it('sem equivalente gravado, usa o totalAmount como antes', () => {
      expect(paymentTotalBrl({ totalAmount: 200, currency: 'USD', totalAmountBrl: null })).toBe(200);
    });
  });

  describe('chargeRecoveryBrl', () => {
    const payment = { totalAmount: 100 };
    const c = (id: string, status: string, metadata: unknown = null) => ({ id, status, amount: 33.33, metadata });

    it('Payment de uma cobrança só abate o Payment inteiro', () => {
      expect(chargeRecoveryBrl({ id: 'a', status: 'CONFIRMED', amount: 100 }, payment, [])).toBe(100);
    });

    it('parcela com outras em aberto abate a própria fatia', () => {
      expect(chargeRecoveryBrl(c('a', 'CONFIRMED'), payment, [c('a', 'CONFIRMED'), c('b', 'PENDING'), c('d', 'PENDING')])).toBe(33.33);
    });

    it('última parcela fecha os centavos, contando as adiantadas como quitadas', () => {
      const irmas = [
        c('a', 'CONFIRMED', { recoveredBrl: 33.33 }),
        c('b', 'CANCELLED', { advancedBy: 'adv' }),
        c('d', 'CONFIRMED'),
      ];
      expect(chargeRecoveryBrl(c('d', 'CONFIRMED'), payment, irmas)).toBe(33.34);
    });

    it('cancelamento comum (não adiantamento) não deixa a última levar o valor da cancelada', () => {
      const irmas = [c('a', 'CONFIRMED', { recoveredBrl: 33.33 }), c('b', 'CANCELLED'), c('d', 'CONFIRMED')];
      expect(chargeRecoveryBrl(c('d', 'CONFIRMED'), payment, irmas)).toBe(33.33);
    });

    it('Payment confirmado antes da baixa por parcela não abate de novo', () => {
      const irmas = [c('a', 'CONFIRMED'), c('b', 'CONFIRMED'), c('d', 'PENDING')];
      expect(chargeRecoveryBrl(c('b', 'CONFIRMED'), payment, irmas)).toBe(0);
    });
  });

  describe('isAdvanceable', () => {
    it('aceita parcela pendente a vencer', () => {
      expect(isAdvanceable(candidata('a', '2026-12-10'), hoje)).toBe(true);
    });

    it('aceita parcela que vence hoje', () => {
      expect(isAdvanceable(candidata('a', '2026-11-13T00:00:00Z'), hoje)).toBe(true);
    });

    it.each([
      ['vencida', candidata('a', '2026-11-01')],
      ['paga', candidata('a', '2026-12-10', { status: 'CONFIRMED' })],
      ['em processamento', candidata('a', '2026-12-10', { status: 'PROCESSING' })],
      ['entrada', candidata('a', '2026-12-10', { isDownPayment: true })],
      ['assinatura PayPal', candidata('a', '2026-12-10', { gateway: 'PAYPAL' })],
      ['cartão parcelado numa cobrança só', candidata('a', '2026-12-10', { metadata: { installments: 6 } })],
      ['outro adiantamento', candidata('a', '2026-12-10', { metadata: { advance: { chargeIds: ['x'] } } })],
    ])('recusa parcela %s', (_, c) => {
      expect(isAdvanceable(c, hoje)).toBe(false);
    });
  });

  it('selectLastCharges pega as N de vencimento mais distante', () => {
    const lista = [candidata('jan', '2027-01-10'), candidata('mar', '2027-03-10'), candidata('fev', '2027-02-10')];
    expect(selectLastCharges(lista, 2).map((c) => c.id)).toEqual(['mar', 'fev']);
  });

  it('quoteAdvance: 5% sobre o valor de face', () => {
    expect(quoteAdvance([{ shareBrl: 333.33 }, { shareBrl: 333.34 }])).toEqual({
      faceValueBrl: 666.67,
      discountPercent: 5,
      discountBrl: 33.33,
      amountBrl: 633.34,
    });
  });

  describe('advanceAmortizationBrl', () => {
    const advance = { chargeIds: ['a', 'b'], faceValueBrl: 1000, discountBrl: 50, discountPercent: 5 };

    it('todas as cobertas canceladas: amortiza o valor de face', () => {
      expect(advanceAmortizationBrl(advance, 950, 1000)).toBe(1000);
    });

    it('centavo do arredondamento da última parcela entra na amortização', () => {
      expect(advanceAmortizationBrl(advance, 950, 1000.01)).toBe(1000.01);
    });

    it('metade paga por fora: amortiza o resto + o que entrou além do preço dele', () => {
      expect(advanceAmortizationBrl(advance, 950, 500)).toBe(975);
    });

    it('todas pagas por fora: amortiza só o que entrou', () => {
      expect(advanceAmortizationBrl(advance, 950, 0)).toBe(950);
    });
  });
});
