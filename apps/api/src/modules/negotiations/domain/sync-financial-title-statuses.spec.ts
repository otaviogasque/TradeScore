import { syncFinancialTitleStatuses } from './negotiation-installments';

function txCom(installments: Array<{ status: string }>, titleStatus = 'OPEN') {
  return {
    financialTitle: {
      findUnique: jest.fn().mockResolvedValue({ id: 't1', status: titleStatus }),
      update: jest.fn(),
    },
    installment: { findMany: jest.fn().mockResolvedValue(installments) },
  };
}

const statusGravado = (tx: ReturnType<typeof txCom>) => tx.financialTitle.update.mock.calls[0]?.[0].data.status;

describe('syncFinancialTitleStatuses', () => {
  it.each([
    [['PAID', 'PAID'], 'PAID'],
    [['PAID', 'PENDING'], 'PARTIALLY_PAID'],
    [['PENDING', 'OVERDUE'], 'OPEN'],
    [['RENEGOTIATED', 'PAID'], 'IN_NEGOTIATION'],
  ])('%j vira %s (regra de antes, sem parcela cancelada)', async (statuses, esperado) => {
    const tx = txCom(statuses.map((status) => ({ status })));
    await syncFinancialTitleStatuses(tx as any, ['t1']);
    expect(statusGravado(tx)).toBe(esperado);
  });

  // Plano trocado na origem (upgrade/downsell): as futuras do plano antigo são
  // canceladas pela reconciliação do sync.
  it('parcela cancelada não pesa: resto pago = título pago', async () => {
    const tx = txCom([{ status: 'PAID' }, { status: 'CANCELLED' }]);
    await syncFinancialTitleStatuses(tx as any, ['t1']);
    expect(statusGravado(tx)).toBe('PAID');
  });

  it('cancelada + a vencer: título continua aberto', async () => {
    const tx = txCom([{ status: 'CANCELLED' }, { status: 'PENDING' }]);
    await syncFinancialTitleStatuses(tx as any, ['t1']);
    expect(statusGravado(tx)).toBe('OPEN');
  });

  it('tudo cancelado: título cancelado', async () => {
    const tx = txCom([{ status: 'CANCELLED' }, { status: 'CANCELLED' }]);
    await syncFinancialTitleStatuses(tx as any, ['t1']);
    expect(statusGravado(tx)).toBe('CANCELLED');
  });

  it('título baixado (WRITTEN_OFF) não é tocado', async () => {
    const tx = txCom([{ status: 'PAID' }], 'WRITTEN_OFF');
    await syncFinancialTitleStatuses(tx as any, ['t1']);
    expect(tx.financialTitle.update).not.toHaveBeenCalled();
  });
});
