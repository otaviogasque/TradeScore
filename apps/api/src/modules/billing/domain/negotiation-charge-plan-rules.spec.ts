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

  // Limitação registrada: o valor já vem convertido pela cotação da tela.
  it('nao verifica quando ha item em moeda estrangeira', () => {
    expect(() =>
      assertChargesMatchProposedAmount('1498.00', [{ totalValue: 270, currency: 'USD' }]),
    ).not.toThrow();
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
