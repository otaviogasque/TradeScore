import { completeCoveredInstallmentsTx, revertCoveredInstallmentsTx, recoverInstallmentsTx } from './negotiation-installments';

function buildTx(overrides: any = {}) {
  return {
    negotiationInstallment: { findMany: jest.fn().mockResolvedValue([]) },
    installment: { findMany: jest.fn().mockResolvedValue([]), update: jest.fn() },
    financialTitle: { findUnique: jest.fn(), update: jest.fn() },
    ...overrides,
  };
}

describe('completeCoveredInstallmentsTx', () => {
  it('não faz nada quando a negociação não cobre nenhuma parcela', async () => {
    const tx = buildTx();

    await completeCoveredInstallmentsTx(tx as any, 'neg-1');

    expect(tx.installment.update).not.toHaveBeenCalled();
    expect(tx.financialTitle.update).not.toHaveBeenCalled();
  });

  it('marca todas as parcelas cobertas como PAID com paidAmount = amount e o título como PAID', async () => {
    const tx = buildTx({
      negotiationInstallment: {
        findMany: jest.fn().mockResolvedValue([{ installmentId: 'inst-1' }, { installmentId: 'inst-2' }]),
      },
      installment: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'RENEGOTIATED', financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 300, status: 'RENEGOTIATED', financialTitleId: 'title-1' },
          ])
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'PAID', financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 300, status: 'PAID', financialTitleId: 'title-1' },
          ]),
        update: jest.fn(),
      },
      financialTitle: {
        findUnique: jest.fn().mockResolvedValue({ id: 'title-1', status: 'IN_NEGOTIATION' }),
        update: jest.fn(),
      },
    });

    await completeCoveredInstallmentsTx(tx as any, 'neg-1');

    expect(tx.installment.update).toHaveBeenCalledWith({
      where: { id: 'inst-1' },
      data: { status: 'PAID', paidAmount: 500, paidAt: expect.any(Date) },
    });
    expect(tx.installment.update).toHaveBeenCalledWith({
      where: { id: 'inst-2' },
      data: { status: 'PAID', paidAmount: 300, paidAt: expect.any(Date) },
    });
    expect(tx.financialTitle.update).toHaveBeenCalledWith({ where: { id: 'title-1' }, data: { status: 'PAID' } });
  });

  it('não mexe em parcelas já PAID nem em títulos já WRITTEN_OFF/CANCELLED', async () => {
    const tx = buildTx({
      negotiationInstallment: { findMany: jest.fn().mockResolvedValue([{ installmentId: 'inst-1' }]) },
      installment: {
        findMany: jest.fn().mockResolvedValue([{ id: 'inst-1', amount: 500, status: 'PAID', financialTitleId: 'title-1' }]),
        update: jest.fn(),
      },
      financialTitle: {
        findUnique: jest.fn().mockResolvedValue({ id: 'title-1', status: 'WRITTEN_OFF' }),
        update: jest.fn(),
      },
    });

    await completeCoveredInstallmentsTx(tx as any, 'neg-1');

    expect(tx.installment.update).not.toHaveBeenCalled();
    expect(tx.financialTitle.update).not.toHaveBeenCalled();
  });

  it('mantém o título PARTIALLY_PAID quando ele tem outras parcelas ainda em aberto fora da negociação', async () => {
    const tx = buildTx({
      negotiationInstallment: { findMany: jest.fn().mockResolvedValue([{ installmentId: 'inst-1' }]) },
      installment: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([{ id: 'inst-1', amount: 500, status: 'RENEGOTIATED', financialTitleId: 'title-1' }])
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'PAID', financialTitleId: 'title-1' },
            { id: 'inst-3', amount: 200, status: 'PENDING', financialTitleId: 'title-1' },
          ]),
        update: jest.fn(),
      },
      financialTitle: {
        findUnique: jest.fn().mockResolvedValue({ id: 'title-1', status: 'IN_NEGOTIATION' }),
        update: jest.fn(),
      },
    });

    await completeCoveredInstallmentsTx(tx as any, 'neg-1');

    expect(tx.financialTitle.update).toHaveBeenCalledWith({ where: { id: 'title-1' }, data: { status: 'PARTIALLY_PAID' } });
  });
});

describe('revertCoveredInstallmentsTx', () => {
  it('devolve para OVERDUE parcelas RENEGOTIATED com vencimento no passado', async () => {
    const past = new Date('2020-01-01');
    const tx = buildTx({
      negotiationInstallment: { findMany: jest.fn().mockResolvedValue([{ installmentId: 'inst-1' }]) },
      installment: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([{ id: 'inst-1', amount: 500, status: 'RENEGOTIATED', dueDate: past, financialTitleId: 'title-1' }])
          .mockResolvedValueOnce([{ id: 'inst-1', amount: 500, status: 'OVERDUE', financialTitleId: 'title-1' }]),
        update: jest.fn(),
      },
      financialTitle: {
        findUnique: jest.fn().mockResolvedValue({ id: 'title-1', status: 'IN_NEGOTIATION' }),
        update: jest.fn(),
      },
    });

    await revertCoveredInstallmentsTx(tx as any, 'neg-1');

    expect(tx.installment.update).toHaveBeenCalledWith({ where: { id: 'inst-1' }, data: { status: 'OVERDUE' } });
    expect(tx.financialTitle.update).toHaveBeenCalledWith({ where: { id: 'title-1' }, data: { status: 'OPEN' } });
  });

  it('devolve para PENDING parcelas RENEGOTIATED com vencimento futuro, sem tocar nas já pagas', async () => {
    const future = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const tx = buildTx({
      negotiationInstallment: {
        findMany: jest.fn().mockResolvedValue([{ installmentId: 'inst-1' }, { installmentId: 'inst-2' }]),
      },
      installment: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'RENEGOTIATED', dueDate: future, financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 300, status: 'PAID', dueDate: future, financialTitleId: 'title-1' },
          ])
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'PENDING', financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 300, status: 'PAID', financialTitleId: 'title-1' },
          ]),
        update: jest.fn(),
      },
      financialTitle: {
        findUnique: jest.fn().mockResolvedValue({ id: 'title-1', status: 'IN_NEGOTIATION' }),
        update: jest.fn(),
      },
    });

    await revertCoveredInstallmentsTx(tx as any, 'neg-1');

    expect(tx.installment.update).toHaveBeenCalledTimes(1);
    expect(tx.installment.update).toHaveBeenCalledWith({ where: { id: 'inst-1' }, data: { status: 'PENDING' } });
    expect(tx.financialTitle.update).toHaveBeenCalledWith({ where: { id: 'title-1' }, data: { status: 'PARTIALLY_PAID' } });
  });

  it('mantém o título IN_NEGOTIATION se ainda restar outra parcela RENEGOTIATED coberta por outra negociação', async () => {
    const future = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const tx = buildTx({
      negotiationInstallment: { findMany: jest.fn().mockResolvedValue([{ installmentId: 'inst-1' }]) },
      installment: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([{ id: 'inst-1', amount: 500, status: 'RENEGOTIATED', dueDate: future, financialTitleId: 'title-1' }])
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'PENDING', financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 300, status: 'RENEGOTIATED', financialTitleId: 'title-1' },
          ]),
        update: jest.fn(),
      },
      financialTitle: {
        findUnique: jest.fn().mockResolvedValue({ id: 'title-1', status: 'IN_NEGOTIATION' }),
        update: jest.fn(),
      },
    });

    await revertCoveredInstallmentsTx(tx as any, 'neg-1');

    expect(tx.financialTitle.update).toHaveBeenCalledWith({ where: { id: 'title-1' }, data: { status: 'IN_NEGOTIATION' } });
  });
});

describe('recoverInstallmentsTx', () => {
  it('recobre (RENEGOTIATED) parcelas PENDING/OVERDUE cobertas pela negociação restaurada', async () => {
    const tx = buildTx({
      negotiationInstallment: {
        findMany: jest.fn().mockResolvedValue([{ installmentId: 'inst-1' }, { installmentId: 'inst-2' }]),
      },
      installment: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'PENDING', financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 300, status: 'OVERDUE', financialTitleId: 'title-1' },
          ])
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'RENEGOTIATED', financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 300, status: 'RENEGOTIATED', financialTitleId: 'title-1' },
          ]),
        update: jest.fn(),
      },
      financialTitle: {
        findUnique: jest.fn().mockResolvedValue({ id: 'title-1', status: 'OPEN' }),
        update: jest.fn(),
      },
    });

    await recoverInstallmentsTx(tx as any, 'neg-1');

    expect(tx.installment.update).toHaveBeenCalledWith({ where: { id: 'inst-1' }, data: { status: 'RENEGOTIATED' } });
    expect(tx.installment.update).toHaveBeenCalledWith({ where: { id: 'inst-2' }, data: { status: 'RENEGOTIATED' } });
    expect(tx.financialTitle.update).toHaveBeenCalledWith({ where: { id: 'title-1' }, data: { status: 'IN_NEGOTIATION' } });
  });

  it('não mexe em parcelas já PAID nem em parcelas já cobertas por outra negociação (RENEGOTIATED)', async () => {
    const tx = buildTx({
      negotiationInstallment: {
        findMany: jest.fn().mockResolvedValue([{ installmentId: 'inst-1' }, { installmentId: 'inst-2' }]),
      },
      installment: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'PAID', financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 300, status: 'RENEGOTIATED', financialTitleId: 'title-1' },
          ])
          .mockResolvedValueOnce([
            { id: 'inst-1', amount: 500, status: 'PAID', financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 300, status: 'RENEGOTIATED', financialTitleId: 'title-1' },
          ]),
        update: jest.fn(),
      },
      financialTitle: {
        findUnique: jest.fn().mockResolvedValue({ id: 'title-1', status: 'IN_NEGOTIATION' }),
        update: jest.fn(),
      },
    });

    await recoverInstallmentsTx(tx as any, 'neg-1');

    expect(tx.installment.update).not.toHaveBeenCalled();
  });

  it('não faz nada quando a negociação não cobre nenhuma parcela', async () => {
    const tx = buildTx();

    await recoverInstallmentsTx(tx as any, 'neg-1');

    expect(tx.installment.update).not.toHaveBeenCalled();
    expect(tx.financialTitle.update).not.toHaveBeenCalled();
  });
});
