import { deriveCustomerSummary, productOfTitle } from './customer-summary';

function installment(overrides: Partial<{ status: string; amount: any; dueDate: Date }> = {}) {
  return { status: 'PENDING', amount: 100, dueDate: new Date('2026-01-01'), ...overrides };
}

function title(overrides: Partial<{ status: string; isWrittenOff: boolean; installments: any[]; description: string | null; costCenter: string | null; paymentMethod: string | null; unit: string | null }> = {}) {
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
      productDescriptions: [],
      units: [],
      products: [],
      platforms: [],
      platformOpenAmount: 0,
      onlyPlatformDebt: false,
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

  it('status ativo quando há título OPEN ou PARTIALLY_PAID com parcela vencida', () => {
    const vencida = [installment({ status: 'OVERDUE' })];
    expect(deriveCustomerSummary([title({ status: 'OPEN', installments: vencida })]).status).toBe('ativo');
    expect(deriveCustomerSummary([title({ status: 'PARTIALLY_PAID', installments: vencida })]).status).toBe('ativo');
  });

  describe('em dia', () => {
    const today = new Date('2026-11-13T12:00:00Z');
    const futura = () => installment({ status: 'PENDING', dueDate: new Date('2026-12-10') });

    it('título aberto só com parcelas a vencer é em_dia, não inadimplente', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [futura(), installment({ status: 'PAID' })] })],
        undefined,
        today,
      );
      expect(result.status).toBe('em_dia');
      expect(result.openAmount).toBe(0);
    });

    it('PENDING com vencimento já passado conta como vencida (ativo)', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [futura(), installment({ status: 'PENDING', dueDate: new Date('2026-11-01') })] })],
        undefined,
        today,
      );
      expect(result.status).toBe('ativo');
    });

    it('um título vencido basta para ser inadimplente, mesmo com outro em dia', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [futura()] }), title({ installments: [installment({ status: 'OVERDUE' })] })],
        undefined,
        today,
      );
      expect(result.status).toBe('ativo');
    });

    it('distrato com parcela vencida continua inadimplente, embora fora do valor', () => {
      const result = deriveCustomerSummary(
        [title({ isWrittenOff: true, installments: [installment({ status: 'OVERDUE' })] })],
        undefined,
        today,
      );
      expect(result.status).toBe('ativo');
      expect(result.openAmount).toBe(0);
    });

    it('negociação continua vencendo em_dia', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [futura()] }), title({ status: 'IN_NEGOTIATION' })],
        undefined,
        today,
      );
      expect(result.status).toBe('em_negociacao');
    });

    it('vencida só em dívida de plataforma não torna o aluno inadimplente', () => {
      const result = deriveCustomerSummary(
        [
          title({ installments: [futura()] }),
          title({ paymentMethod: 'Provi', installments: [installment({ status: 'OVERDUE' })] }),
        ],
        undefined,
        today,
      );
      expect(result.status).toBe('em_dia');
    });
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

  describe('multa/juros de atraso (lateFeeConfig)', () => {
    const today = new Date('2026-02-01');

    it('sem lateFeeConfig, comportamento fica igual ao anterior (sem acréscimo)', () => {
      const result = deriveCustomerSummary([
        title({ installments: [installment({ status: 'OVERDUE', amount: 100, dueDate: new Date('2026-01-01') })] }),
      ]);
      expect(result.openAmount).toBe(100);
    });

    // Decisão de 05/10/2026: só o que já venceu é valor devido. Parcela PENDING com
    // vencimento futuro é "a vencer" — fica no histórico, fora do valor.
    it('parcela PENDING ainda não vencida não entra no valor devido', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [installment({ status: 'PENDING', amount: 100, dueDate: new Date('2026-05-01') })] })],
        { penaltyPercent: 2, monthlyInterestRate: 1 },
        today,
      );
      expect(result.openAmount).toBe(0);
    });

    it('parcela PENDING já vencida conta no valor, sem multa/juros (multa é de OVERDUE)', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [installment({ status: 'PENDING', amount: 100, dueDate: new Date('2026-01-10') })] })],
        { penaltyPercent: 2, monthlyInterestRate: 1 },
        today,
      );
      expect(result.openAmount).toBe(100);
    });

    it('vencida + a vencer: só a vencida soma', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [
          installment({ status: 'OVERDUE', amount: 50, dueDate: today }),
          installment({ status: 'PENDING', amount: 999, dueDate: new Date('2026-03-01') }),
        ] })],
        { penaltyPercent: 0, monthlyInterestRate: 0 },
        today,
      );
      expect(result.openAmount).toBe(50);
    });

    it('aplica multa fixa uma única vez ao entrar em atraso', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [installment({ status: 'OVERDUE', amount: 100, dueDate: today })] })],
        { penaltyPercent: 2, monthlyInterestRate: 0 },
        today,
      );
      expect(result.openAmount).toBe(100);
    });

    it('aplica juros simples pro-rata por dia de atraso, sem compor', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [installment({ status: 'OVERDUE', amount: 3000, dueDate: new Date('2026-01-01') })] })],
        { penaltyPercent: 0, monthlyInterestRate: 3 },
        today,
      );
      // 31 dias de atraso, juros ao mês de 3% pro-rata por dia (3000 * 0.03/30 * 31 = 93)
      expect(result.openAmount).toBeCloseTo(3093, 2);
    });

    it('soma multa fixa + juros pro-rata quando ambos configurados', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [installment({ status: 'OVERDUE', amount: 1000, dueDate: new Date('2026-01-01') })] })],
        { penaltyPercent: 2, monthlyInterestRate: 1 },
        today,
      );
      // multa: 1000*0.02 = 20; juros: 1000*0.01/30*31 = 10.33...
      expect(result.openAmount).toBeCloseTo(1000 + 20 + (1000 * 0.01 * 31) / 30, 2);
    });

    it('aplica juros escalonados por faixa de dias em atraso quando interestTiers está configurado', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [installment({ status: 'OVERDUE', amount: 3000, dueDate: new Date('2026-01-01') })] })],
        {
          penaltyPercent: 0,
          monthlyInterestRate: 99, // ignorado — interestTiers tem prioridade
          interestTiers: [
            { maxDays: 15, monthlyRate: 1 },
            { maxDays: null, monthlyRate: 2 },
          ],
        },
        today,
      );
      // 31 dias de atraso: 15 dias a 1%/mês (3000*0.01/30*15=15) + 16 dias a 2%/mês (3000*0.02/30*16=32)
      expect(result.openAmount).toBeCloseTo(3000 + 15 + 32, 2);
    });

    it('interestTiers vazio cai de volta para monthlyInterestRate (taxa única)', () => {
      const result = deriveCustomerSummary(
        [title({ installments: [installment({ status: 'OVERDUE', amount: 3000, dueDate: new Date('2026-01-01') })] })],
        { penaltyPercent: 0, monthlyInterestRate: 3, interestTiers: [] },
        today,
      );
      expect(result.openAmount).toBeCloseTo(3093, 2);
    });
  });
});

// Produto: o filtro e o cadastro do aluno ficavam vazios porque só description
// contava, e ela é nula em todo título do BigQuery (lá 'descricao' é o nome do
// aluno). O produto vem do centro de custo.
describe('productOfTitle', () => {
  it('título do BigQuery: produto = centro de custo', () => {
    expect(productOfTitle({ description: null, costCenter: '0523 Mem' })).toBe('0523 Mem');
  });

  it('produto digitado no cadastro manual vence o centro de custo', () => {
    expect(productOfTitle({ description: 'Mentoria', costCenter: '0523 Mem' })).toBe('Mentoria');
  });

  it.each([[null, null], ['   ', '  '], [undefined, undefined]])('sem nenhum dos dois (%p, %p): null', (d, c) => {
    expect(productOfTitle({ description: d as any, costCenter: c as any })).toBeNull();
  });

  it('apara espaços', () => {
    expect(productOfTitle({ description: '  ', costCenter: ' Aldeia 0225ALD ' })).toBe('Aldeia 0225ALD');
  });
});

describe('deriveCustomerSummary — productDescriptions', () => {
  it('lista os produtos dos títulos, sem repetir, vindos do centro de custo', () => {
    const r = deriveCustomerSummary([
      title({ costCenter: '0523 Mem' }),
      title({ costCenter: '0523 Mem' }),
      title({ costCenter: '0522 Member Tribe' }),
      title({ costCenter: null }),
    ]);
    expect(r.productDescriptions.sort()).toEqual(['0522 Member Tribe', '0523 Mem']);
  });
});

// Provi, TMB e Hotmart cobram a dívida delas: fora do valor devido e do status.
describe('deriveCustomerSummary — dívida de plataforma', () => {
  const vencida = () => installment({ status: 'OVERDUE', amount: 100 });

  it('aluno só com dívida Provi: valor devido zero, valor na plataforma separado, some por padrão', () => {
    const r = deriveCustomerSummary([title({ paymentMethod: 'Provi MaaS', installments: [vencida(), vencida()] })]);
    expect(r).toMatchObject({ openAmount: 0, oldestOverdueDueDate: null, status: 'inativo', platforms: ['Provi'], onlyPlatformDebt: true });
    expect(r.platformOpenAmount).toBe(200);
  });

  it('misto: só a dívida da TradeStars entra no valor e no status; selo da plataforma', () => {
    const r = deriveCustomerSummary([
      title({ paymentMethod: 'BOLETO BANCÁRIO', installments: [installment({ amount: 50 })] }),
      title({ paymentMethod: 'tmb', installments: [vencida()] }),
    ]);
    expect(r).toMatchObject({ openAmount: 50, status: 'ativo', platforms: ['TMB'], onlyPlatformDebt: false, platformOpenAmount: 100 });
  });

  it('título baixado (distrato) de plataforma não soma no valor da plataforma', () => {
    const r = deriveCustomerSummary([title({ paymentMethod: 'Hotmart', isWrittenOff: true, installments: [vencida()] })]);
    expect(r).toMatchObject({ platforms: ['Hotmart'], platformOpenAmount: 0, onlyPlatformDebt: true });
  });

  it('produto da dívida de plataforma continua aparecendo no filtro de produto', () => {
    const r = deriveCustomerSummary([title({ paymentMethod: 'Provi MaaS', costCenter: '0920PRO' })]);
    expect(r.productDescriptions).toEqual(['0920PRO']);
  });
});

describe('deriveCustomerSummary — unidades', () => {
  it('lista as unidades das dívidas, sem repetir e aparando espaços', () => {
    const r = deriveCustomerSummary([title({ unit: 'Tribo' }), title({ unit: ' Tribo ' }), title({ unit: 'Aldeia' }), title({ unit: null })]);
    expect(r.units.sort()).toEqual(['Aldeia', 'Tribo']);
  });
});

describe('deriveCustomerSummary — produto com unidade', () => {
  it('junta cada produto com a unidade da dívida dele, sem repetir', () => {
    const r = deriveCustomerSummary([
      title({ costCenter: '0523 Mem', unit: 'Tribo' }),
      title({ costCenter: '0523 Mem', unit: 'Tribo' }),
      title({ costCenter: 'Aldeia 0225ALD', unit: 'Aldeia' }),
      title({ costCenter: '0999X', unit: null }),
    ]);
    expect(r.products).toEqual([
      { name: '0523 Mem', unit: 'Tribo' },
      { name: 'Aldeia 0225ALD', unit: 'Aldeia' },
      { name: '0999X', unit: null },
    ]);
  });
});
