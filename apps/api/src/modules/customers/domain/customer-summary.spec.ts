import { deriveCustomerSummary } from './customer-summary';

function installment(overrides: Partial<{ status: string; amount: any; dueDate: Date }> = {}) {
  return { status: 'PENDING', amount: 100, dueDate: new Date('2026-01-01'), ...overrides };
}

function title(overrides: Partial<{ status: string; isWrittenOff: boolean; installments: any[] }> = {}) {
  return { status: 'OPEN', isWrittenOff: false, installments: [], ...overrides };
}

describe('deriveCustomerSummary', () => {
  it('retorna inativo/zero quando não há títulos', () => {
    const result = deriveCustomerSummary([]);
    expect(result).toEqual({
      openAmount: 0,
      status: 'inativo',
      titlesCount: 0,
      oldestOverdueDueDate: null,
    });
  });

  it('soma amount das parcelas PENDING/OVERDUE como openAmount', () => {
    const result = deriveCustomerSummary([
      title({
        installments: [
          installment({ status: 'PENDING', amount: 100 }),
          installment({ status: 'OVERDUE', amount: 50 }),
          installment({ status: 'PAID', amount: 999 }),
        ],
      }),
    ]);
    expect(result.openAmount).toBe(150);
  });

  it('ignora installments de títulos com isWrittenOff=true no cálculo de openAmount', () => {
    const result = deriveCustomerSummary([
      title({ isWrittenOff: true, installments: [installment({ status: 'OVERDUE', amount: 500 })] }),
    ]);
    expect(result.openAmount).toBe(0);
  });

  it('status em_negociacao quando algum título está IN_NEGOTIATION', () => {
    const result = deriveCustomerSummary([title({ status: 'OPEN' }), title({ status: 'IN_NEGOTIATION' })]);
    expect(result.status).toBe('em_negociacao');
  });

  it('status ativo quando há título OPEN ou PARTIALLY_PAID sem nenhum em negociação', () => {
    expect(deriveCustomerSummary([title({ status: 'OPEN' })]).status).toBe('ativo');
    expect(deriveCustomerSummary([title({ status: 'PARTIALLY_PAID' })]).status).toBe('ativo');
  });

  it('status quitado quando existe título mas todos estão PAID/WRITTEN_OFF/CANCELLED', () => {
    const result = deriveCustomerSummary([
      title({ status: 'PAID' }),
      title({ status: 'WRITTEN_OFF', isWrittenOff: true }),
      title({ status: 'CANCELLED' }),
    ]);
    expect(result.status).toBe('quitado');
  });

  it('titlesCount reflete a quantidade de títulos recebidos', () => {
    const result = deriveCustomerSummary([title(), title(), title()]);
    expect(result.titlesCount).toBe(3);
  });

  it('oldestOverdueDueDate é a menor dueDate entre parcelas OVERDUE', () => {
    const result = deriveCustomerSummary([
      title({
        installments: [
          installment({ status: 'OVERDUE', dueDate: new Date('2026-03-01') }),
          installment({ status: 'OVERDUE', dueDate: new Date('2026-01-15') }),
          installment({ status: 'PENDING', dueDate: new Date('2025-01-01') }),
        ],
      }),
    ]);
    expect(result.oldestOverdueDueDate).toEqual(new Date('2026-01-15'));
  });

  it('oldestOverdueDueDate é null quando não há parcelas OVERDUE', () => {
    const result = deriveCustomerSummary([title({ installments: [installment({ status: 'PENDING' })] })]);
    expect(result.oldestOverdueDueDate).toBeNull();
  });
});
