import {
  assertChargesMatchProposedAmount,
  assertNegotiationAcceptsCharges,
  assertNoGeneratedPlan,
} from './negotiation-charge-plan-rules';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';

describe('assertChargesMatchProposedAmount', () => {
  it('aceita a soma exata, com centavos que em float nao fecham (0.1 + 0.2)', () => {
    expect(() =>
      assertChargesMatchProposedAmount('0.30', [{ totalValue: 0.1 }, { totalValue: 0.2 }]),
    ).not.toThrow();
  });

  it('aceita Decimal do Prisma (qualquer coisa com toString)', () => {
    const decimal = { toString: () => '1498.00' };
    expect(() => assertChargesMatchProposedAmount(decimal, [{ totalValue: 1498 }])).not.toThrow();
  });

  it.each([
    ['um centavo a menos', 1497.99],
    ['um centavo a mais', 1498.01],
    ['metade', 749],
  ])('recusa %s', (_caso, totalValue) => {
    expect(() => assertChargesMatchProposedAmount('1498.00', [{ totalValue }])).toThrow(/precisa ser igual/);
  });

  it('a mensagem diz os dois valores, para quem corrige saber quanto falta', () => {
    expect(() => assertChargesMatchProposedAmount('1498.00', [{ totalValue: 1000 }])).toThrow(
      /R\$\s?1\.000,00.*R\$\s?1\.498,00/,
    );
  });

  // VULN-006: antes estes itens eram pulados. Agora entram convertidos.
  describe('moeda estrangeira', () => {
    const taxas = { BRL: 1, USD: 0.2 }; // R$ 1 = US$ 0,20

    it('converte para reais e confere: US$ 200 = R$ 1.000', () => {
      expect(() => assertChargesMatchProposedAmount('1000.00', [{ totalValue: 200, currency: 'USD' }], taxas)).not.toThrow();
    });

    it('soma BRL + USD', () => {
      expect(() =>
        assertChargesMatchProposedAmount('1000.00', [{ totalValue: 500 }, { totalValue: 100, currency: 'USD' }], taxas),
      ).not.toThrow();
    });

    it('recusa valor muito abaixo, que antes passava (US$ 20 sobre R$ 1.000)', () => {
      expect(() => assertChargesMatchProposedAmount('1000.00', [{ totalValue: 20, currency: 'USD' }], taxas)).toThrow(/precisa ser igual/);
    });

    it('aceita até 2% de diferença de cotação, e não mais', () => {
      expect(() => assertChargesMatchProposedAmount('1000.00', [{ totalValue: 196.2, currency: 'USD' }], taxas)).not.toThrow();
      expect(() => assertChargesMatchProposedAmount('1000.00', [{ totalValue: 190, currency: 'USD' }], taxas)).toThrow();
    });

    it('a folga vale só sobre a parte estrangeira, não sobre a parte em reais', () => {
      // R$ 980 em PIX + US$ 2 (R$ 10) = R$ 990: faltam R$ 10, e a folga é 2% dos
      // R$ 10 em dólar (R$ 0,20) — não 2% dos R$ 1.000 (R$ 20), que deixaria passar.
      expect(() =>
        assertChargesMatchProposedAmount('1000.00', [{ totalValue: 980 }, { totalValue: 2, currency: 'USD' }], taxas),
      ).toThrow();
    });

    it('valor em R$ informado pela equipe: aceito dentro da folga da cotação', () => {
      expect(() =>
        assertChargesMatchProposedAmount('1000.00', [{ totalValue: 200, currency: 'USD', totalValueBrl: 1015 }], taxas),
      ).not.toThrow();
    });

    it('valor em R$ muito diferente da cotação é recusado (ele abate da negociação)', () => {
      expect(() =>
        assertChargesMatchProposedAmount('1000.00', [{ totalValue: 200, currency: 'USD', totalValueBrl: 10 }], taxas),
      ).toThrow(/valor em reais/);
    });

    it.each([[null], [{ BRL: 1 }], [{ USD: 0 }]])('sem cotação utilizável (%p), recusa', (r) => {
      expect(() => assertChargesMatchProposedAmount('1000.00', [{ totalValue: 200, currency: 'USD' }], r as any)).toThrow(/cotação/);
    });
  });

  it('valor proposto ausente: recusa (não dá para conferir)', () => {
    expect(() => assertChargesMatchProposedAmount(null, [{ totalValue: 10 }])).toThrow(/sem valor proposto/);
  });

  it('BRL explicito continua verificado', () => {
    expect(() =>
      assertChargesMatchProposedAmount('1498.00', [{ totalValue: 10, currency: 'BRL' }]),
    ).toThrow();
  });
});

describe('assertNegotiationAcceptsCharges', () => {
  it.each(['PENDING', 'IN_PROGRESS', 'AGREED', null, undefined])('%s aceita', (status) => {
    expect(() => assertNegotiationAcceptsCharges({ status })).not.toThrow();
  });

  it.each(['CANCELLED', 'COMPLETED'])('%s recusa', (status) => {
    expect(() => assertNegotiationAcceptsCharges({ status })).toThrow();
  });
});

describe('assertNoGeneratedPlan', () => {
  it('sem plano, ou so FAILED/SKIPPED, passa', () => {
    expect(() => assertNoGeneratedPlan([])).not.toThrow();
    expect(() => assertNoGeneratedPlan([{ status: 'FAILED' }, { status: 'SKIPPED' }])).not.toThrow();
  });

  it('qualquer GENERATED recusa', () => {
    expect(() => assertNoGeneratedPlan([{ status: 'FAILED' }, { status: 'GENERATED' }])).toThrow();
  });

  it('boleto futuro aguardando liberacao tambem recusa (ja esta combinado)', () => {
    expect(() => assertNoGeneratedPlan([{ status: 'AWAITING_RELEASE' }])).toThrow();
  });

  describe('PENDING = outra geração em andamento (OBS-002)', () => {
    const agora = new Date('2026-11-11T12:00:00Z');
    const ha = (min: number) => new Date(agora.getTime() - min * 60 * 1000);

    it('recente recusa', () => {
      expect(() => assertNoGeneratedPlan([{ status: 'PENDING', updatedAt: ha(1) }], agora)).toThrow(/sendo geradas/);
    });

    it('no limite de 10 min ainda recusa', () => {
      expect(() => assertNoGeneratedPlan([{ status: 'PENDING', updatedAt: ha(10) }], agora)).toThrow(/sendo geradas/);
    });

    it('passado do limite libera (função morreu no meio)', () => {
      expect(() => assertNoGeneratedPlan([{ status: 'PENDING', updatedAt: ha(11) }], agora)).not.toThrow();
    });

    it('boleto futuro recém-liberado (criado há dias, virou PENDING agora) recusa', () => {
      const plano = { status: 'PENDING', createdAt: ha(3 * 24 * 60), updatedAt: ha(1) };
      expect(() => assertNoGeneratedPlan([plano], agora)).toThrow(/sendo geradas/);
    });

    it('aceita updatedAt em string (vindo serializado)', () => {
      expect(() => assertNoGeneratedPlan([{ status: 'PENDING', updatedAt: ha(1).toISOString() }], agora)).toThrow();
    });

    it.each([undefined, null, 'data-invalida'])('sem data confiável (%s) recusa — lado seguro', (updatedAt) => {
      expect(() => assertNoGeneratedPlan([{ status: 'PENDING', updatedAt: updatedAt as any }], agora)).toThrow();
    });
  });
});

describe('assertDiscountApproved', () => {
  it.each([null, undefined, 'APPROVED'])('%s libera', (discountApprovalStatus) => {
    expect(() => assertDiscountApproved({ discountApprovalStatus })).not.toThrow();
  });

  it('PENDING bloqueia', () => {
    expect(() => assertDiscountApproved({ discountApprovalStatus: 'PENDING' })).toThrow(/aguardando/);
  });

  // Regressao de 01/10/2026: recusado liberava a cobranca no valor recusado.
  it('REJECTED bloqueia', () => {
    expect(() => assertDiscountApproved({ discountApprovalStatus: 'REJECTED' })).toThrow(/recusado/);
  });
});
