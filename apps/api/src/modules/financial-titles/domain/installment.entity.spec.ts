import { toInstallmentResponse } from './installment.entity';
import { toFinancialTitleResponse } from './financial-title.entity';

const cobertura = (plannedInstallments: number, chargePlans: any[] = []) => [{ negotiation: { plannedInstallments, chargePlans } }];

describe('rótulo da parcela renegociada (07/12/2026)', () => {
  it('negociação de 1x sem entrada: pagamento em análise', () => {
    const r = toInstallmentResponse({ status: 'RENEGOTIATED', amount: '1498', negotiationCoverage: cobertura(1, [{ isDownPayment: false, status: 'FAILED', installments: 1 }]) });
    expect(r.paymentInReview).toBe(true);
    expect(r).not.toHaveProperty('negotiationCoverage');
    expect(r.amount).toBe(1498);
  });

  it('renegociação parcelada (com entrada ou várias parcelas): continua renegociado', () => {
    expect(toInstallmentResponse({ status: 'RENEGOTIATED', negotiationCoverage: cobertura(12) }).paymentInReview).toBeUndefined();
    expect(
      toInstallmentResponse({
        status: 'RENEGOTIATED',
        negotiationCoverage: cobertura(1, [{ isDownPayment: true, status: 'GENERATED', installments: 1 }, { isDownPayment: false, status: 'GENERATED', installments: 11 }]),
      }).paymentInReview,
    ).toBeUndefined();
  });

  it('sem cobertura carregada ou outro status: nada muda', () => {
    expect(toInstallmentResponse({ status: 'RENEGOTIATED' }).paymentInReview).toBeUndefined();
    expect(toInstallmentResponse({ status: 'PAID', negotiationCoverage: cobertura(1) }).paymentInReview).toBeUndefined();
  });

  it('título em negociação só por pagamento de parcela: pagamento em análise', () => {
    const t = toFinancialTitleResponse({
      status: 'IN_NEGOTIATION',
      installments: [
        { status: 'PAID' },
        { status: 'RENEGOTIATED', negotiationCoverage: cobertura(1) },
      ],
    });
    expect(t.paymentInReview).toBe(true);
    const misto = toFinancialTitleResponse({
      status: 'IN_NEGOTIATION',
      installments: [
        { status: 'RENEGOTIATED', negotiationCoverage: cobertura(1) },
        { status: 'RENEGOTIATED', negotiationCoverage: cobertura(12) },
      ],
    });
    expect(misto.paymentInReview).toBeUndefined();
  });
});
