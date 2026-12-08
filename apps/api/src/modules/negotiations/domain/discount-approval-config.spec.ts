import { resolveMaxProposedPercent } from './discount-approval-config';
import { validateProposedAmount } from './negotiation-rules';

describe('teto do valor proposto (07/12/2026)', () => {
  it('padrão de 120% quando ausente, inválido ou abaixo de 100%', () => {
    expect(resolveMaxProposedPercent({})).toBe(120);
    expect(resolveMaxProposedPercent({ max_proposed_amount_percent: 'abc' })).toBe(120);
    expect(resolveMaxProposedPercent({ max_proposed_amount_percent: '90' })).toBe(120);
    expect(resolveMaxProposedPercent({ max_proposed_amount_percent: '130' })).toBe(130);
  });

  it('caso do print: dívida 498,11 com 558,87 proposto (12,2%) passa no padrão', () => {
    expect(validateProposedAmount(498.11, 558.87)).toEqual([]);
    expect(validateProposedAmount(498.11, 558.87, 110)).toEqual(['Valor proposto não pode exceder 110% do valor original']);
  });

  it('o próprio valor do teto passa (comparação em centavos)', () => {
    expect(validateProposedAmount(498.11, 597.73)).toEqual([]);
    expect(validateProposedAmount(498.11, 597.74)).not.toEqual([]);
  });
});
