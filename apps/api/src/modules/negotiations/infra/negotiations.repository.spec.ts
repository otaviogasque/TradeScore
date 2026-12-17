import { NegotiationsRepository } from './negotiations.repository';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ResourceConflictException } from '../../../shared/exceptions/app.exceptions';

describe('NegotiationsRepository', () => {
  let tx: {
    negotiation: { findUniqueOrThrow: jest.Mock; update: jest.Mock; create: jest.Mock };
    negotiationInstallment: { createMany: jest.Mock; findMany: jest.Mock };
    negotiationNote: { create: jest.Mock };
    installment: { updateMany: jest.Mock; findMany: jest.Mock; update: jest.Mock };
    financialTitle: { updateMany: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
    $queryRaw: jest.Mock;
  };
  let prisma: { $transaction: jest.Mock; negotiationInstallment: any };
  let repository: NegotiationsRepository;

  beforeEach(() => {
    tx = {
      negotiation: { findUniqueOrThrow: jest.fn(), update: jest.fn(), create: jest.fn() },
      negotiationInstallment: { createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      negotiationNote: { create: jest.fn() },
      installment: { updateMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]), update: jest.fn() },
      financialTitle: { updateMany: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      // Por padrão finge que as parcelas travadas ainda estão abertas — os
      // testes que validam a corrida/conflito sobrescrevem o retorno.
      $queryRaw: jest.fn().mockResolvedValue([
        { id: 'inst-1', status: 'PENDING' },
        { id: 'inst-2', status: 'PENDING' },
      ]),
    };
    prisma = {
      $transaction: jest.fn((callback) => callback(tx)),
      negotiationInstallment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    repository = new NegotiationsRepository(prisma as unknown as PrismaService);
  });

  describe('registerRecoveryTx', () => {
    it('incrementa amountRecovered, decrementa remainingBalance e passa para AGREED sem completar', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 1000,
        amountRecovered: 200,
        remainingBalance: 800,
        status: 'IN_PROGRESS',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1', amountRecovered: 500, remainingBalance: 500 });

      const result = await repository.registerRecoveryTx(tx as any, 'neg-1', 300);

      expect(tx.negotiation.update).toHaveBeenCalledWith({
        where: { id: 'neg-1' },
        data: { amountRecovered: 500, remainingBalance: 500, status: 'AGREED' },
        include: { customer: { select: { name: true } } },
      });
      expect(result.justCompleted).toBe(false);
      expect(result.justAgreed).toBe(true);
    });

    it('não regrava status nem repete justAgreed quando já está AGREED', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1', proposedAmount: 1000, amountRecovered: 500, remainingBalance: 500, status: 'AGREED',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1' });

      const result = await repository.registerRecoveryTx(tx as any, 'neg-1', 100);

      expect(tx.negotiation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { amountRecovered: 600, remainingBalance: 400 } }),
      );
      expect(result.justAgreed).toBe(false);
    });

    it('valor zero não fecha o acordo', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1', proposedAmount: 1000, amountRecovered: null, remainingBalance: null, status: 'PENDING',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1' });

      const result = await repository.registerRecoveryTx(tx as any, 'neg-1', 0);

      expect(result.justAgreed).toBe(false);
    });

    it('inicializa remainingBalance a partir de proposedAmount quando ainda é null', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 1000,
        amountRecovered: null,
        remainingBalance: null,
        status: 'PENDING',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1' });

      await repository.registerRecoveryTx(tx as any, 'neg-1', 400);

      expect(tx.negotiation.update).toHaveBeenCalledWith({
        where: { id: 'neg-1' },
        data: { amountRecovered: 400, remainingBalance: 600, status: 'AGREED' },
        include: { customer: { select: { name: true } } },
      });
    });

    it('marca justCompleted e status COMPLETED quando o pagamento zera o restante', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 1000,
        amountRecovered: 700,
        remainingBalance: 300,
        status: 'IN_PROGRESS',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1', status: 'COMPLETED' });

      const result = await repository.registerRecoveryTx(tx as any, 'neg-1', 300);

      expect(tx.negotiation.update).toHaveBeenCalledWith({
        where: { id: 'neg-1' },
        data: { amountRecovered: 1000, remainingBalance: 0, status: 'COMPLETED' },
        include: { customer: { select: { name: true } } },
      });
      expect(result.justCompleted).toBe(true);
    });

    it('não deixa remainingBalance negativo quando o valor pago excede o restante', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 1000,
        amountRecovered: 900,
        remainingBalance: 100,
        status: 'IN_PROGRESS',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1' });

      await repository.registerRecoveryTx(tx as any, 'neg-1', 250);

      expect(tx.negotiation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ remainingBalance: 0 }) }),
      );
    });

    it('não repete justCompleted (nem regrava status) quando a negociação já está COMPLETED', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 1000,
        amountRecovered: 1000,
        remainingBalance: 0,
        status: 'COMPLETED',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1' });

      const result = await repository.registerRecoveryTx(tx as any, 'neg-1', 0);

      expect(result.justCompleted).toBe(false);
      expect(tx.negotiation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { amountRecovered: 1000, remainingBalance: 0 } }),
      );
    });
  });

  describe('reverseRecoveryTx', () => {
    it('decrementa amountRecovered e recalcula remainingBalance', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 1000,
        amountRecovered: 600,
        remainingBalance: 400,
        status: 'IN_PROGRESS',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1', amountRecovered: 500, remainingBalance: 500 });

      const result = await repository.reverseRecoveryTx(tx as any, 'neg-1', 100);

      expect(tx.negotiation.update).toHaveBeenCalledWith({
        where: { id: 'neg-1' },
        data: { amountRecovered: 500, remainingBalance: 500 },
        include: { customer: { select: { name: true } } },
      });
      expect(result.negotiation.amountRecovered).toBe(500);
    });

    it('reabre (IN_PROGRESS) uma negociação COMPLETED quando o estorno faz o saldo devedor voltar a ser positivo', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 1000,
        amountRecovered: 1000,
        remainingBalance: 0,
        status: 'COMPLETED',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1', status: 'IN_PROGRESS' });

      await repository.reverseRecoveryTx(tx as any, 'neg-1', 300);

      expect(tx.negotiation.update).toHaveBeenCalledWith({
        where: { id: 'neg-1' },
        data: { amountRecovered: 700, remainingBalance: 300, status: 'IN_PROGRESS' },
        include: { customer: { select: { name: true } } },
      });
    });

    it('não deixa amountRecovered negativo quando o estorno excede o valor recuperado', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 1000,
        amountRecovered: 100,
        remainingBalance: 900,
        status: 'IN_PROGRESS',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1' });

      await repository.reverseRecoveryTx(tx as any, 'neg-1', 300);

      expect(tx.negotiation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ amountRecovered: 0 }) }),
      );
    });

    it('estorno de adiantamento: o saldo volta pelo amortizado, não pelo recuperado', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 1000,
        amountRecovered: 950,
        remainingBalance: 0,
        status: 'COMPLETED',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1' });

      await repository.reverseRecoveryTx(tx as any, 'neg-1', 950, 1000);

      expect(tx.negotiation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { amountRecovered: 0, remainingBalance: 1000, status: 'IN_PROGRESS' } }),
      );
    });
  });

  describe('registerRecoveryTx com amortização (adiantamento)', () => {
    it('recupera o que entrou (950) e tira do saldo o valor de face (1000), concluindo a negociação', async () => {
      tx.negotiation.findUniqueOrThrow.mockResolvedValue({
        id: 'neg-1',
        proposedAmount: 2000,
        amountRecovered: 1000,
        remainingBalance: 1000,
        status: 'IN_PROGRESS',
      });
      tx.negotiation.update.mockResolvedValue({ id: 'neg-1' });

      const result = await repository.registerRecoveryTx(tx as any, 'neg-1', 950, 1000);

      expect(result.justCompleted).toBe(true);
      expect(tx.negotiation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { amountRecovered: 1950, remainingBalance: 0, status: 'COMPLETED' } }),
      );
    });
  });

  describe('findActiveNegotiationInstallmentIds', () => {
    it('retorna vazio sem consultar o banco quando a lista de ids é vazia', async () => {
      const result = await repository.findActiveNegotiationInstallmentIds([]);

      expect(result).toEqual([]);
      expect(prisma.negotiationInstallment.findMany).not.toHaveBeenCalled();
    });

    it('busca vínculos com negociação ainda não cancelada', async () => {
      prisma.negotiationInstallment.findMany.mockResolvedValue([{ installmentId: 'inst-2' }]);

      const result = await repository.findActiveNegotiationInstallmentIds(['inst-1', 'inst-2']);

      expect(prisma.negotiationInstallment.findMany).toHaveBeenCalledWith({
        where: {
          installmentId: { in: ['inst-1', 'inst-2'] },
          negotiation: { status: { not: 'CANCELLED' }, deletedAt: null },
        },
        select: { installmentId: true },
      });
      expect(result).toEqual(['inst-2']);
    });
  });

  describe('createWithInstallments', () => {
    it('cria a negociação com originalAmount calculado, vincula as parcelas e marca RENEGOTIATED/IN_NEGOTIATION', async () => {
      tx.negotiation.create.mockResolvedValue({ id: 'neg-1', originalAmount: 1500 });

      const result = await repository.createWithInstallments(
        { customerId: 'cst-1', createdById: 'usr-1', proposedAmount: 1200 },
        [
          { id: 'inst-1', amount: 1000, financialTitleId: 'title-1' },
          { id: 'inst-2', amount: 500, financialTitleId: 'title-1' },
        ],
      );

      expect(tx.negotiation.create).toHaveBeenCalledWith({
        data: { customerId: 'cst-1', createdById: 'usr-1', proposedAmount: 1200, originalAmount: 1500 },
        include: {
          createdBy: { select: { id: true, name: true } },
          campaign: { select: { id: true, name: true } },
        },
      });
      expect(tx.negotiationInstallment.createMany).toHaveBeenCalledWith({
        data: [
          { negotiationId: 'neg-1', installmentId: 'inst-1' },
          { negotiationId: 'neg-1', installmentId: 'inst-2' },
        ],
      });
      expect(tx.installment.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['inst-1', 'inst-2'] } },
        data: { status: 'RENEGOTIATED' },
      });
      expect(tx.financialTitle.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['title-1'] }, status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
        data: { status: 'IN_NEGOTIATION' },
      });
      expect(result).toEqual({ id: 'neg-1', originalAmount: 1500 });
      // Sem observação: nenhuma anotação criada.
      expect(tx.negotiationNote.create).not.toHaveBeenCalled();
    });

    // 09/11/2026: observação ao registrar (abatimento, combinado...) vira a
    // primeira anotação do histórico, com autor — na MESMA transação.
    it('com observação: cria a primeira anotação, do autor da negociação, dentro da transação', async () => {
      tx.negotiation.create.mockResolvedValue({ id: 'neg-1', originalAmount: 1500 });

      await repository.createWithInstallments(
        { customerId: 'cst-1', createdById: 'usr-1', proposedAmount: 1200, notes: '  Abatimento de R$ 200 combinado com o líder  ' },
        [{ id: 'inst-1', amount: 1000, financialTitleId: 'title-1' }, { id: 'inst-2', amount: 500, financialTitleId: 'title-1' }],
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.negotiationNote.create).toHaveBeenCalledWith({
        data: { negotiationId: 'neg-1', userId: 'usr-1', content: 'Abatimento de R$ 200 combinado com o líder' },
      });
    });

    it('observação só com espaços não cria anotação', async () => {
      tx.negotiation.create.mockResolvedValue({ id: 'neg-1', originalAmount: 1500 });

      await repository.createWithInstallments(
        { customerId: 'cst-1', createdById: 'usr-1', proposedAmount: 1200, notes: '   ' },
        [{ id: 'inst-1', amount: 1000, financialTitleId: 'title-1' }, { id: 'inst-2', amount: 500, financialTitleId: 'title-1' }],
      );

      expect(tx.negotiationNote.create).not.toHaveBeenCalled();
    });

    it('conflito nas parcelas: nem a negociação nem a anotação são criadas', async () => {
      tx.$queryRaw.mockResolvedValue([{ id: 'inst-1', status: 'RENEGOTIATED' }, { id: 'inst-2', status: 'PENDING' }]);

      await expect(
        repository.createWithInstallments(
          { customerId: 'cst-1', createdById: 'usr-1', proposedAmount: 1200, notes: 'Abatimento' },
          [{ id: 'inst-1', amount: 1000, financialTitleId: 'title-1' }, { id: 'inst-2', amount: 500, financialTitleId: 'title-1' }],
        ),
      ).rejects.toThrow(ResourceConflictException);
      expect(tx.negotiationNote.create).not.toHaveBeenCalled();
    });

    it('lança ResourceConflictException e não cria nada quando alguma parcela travada não está mais aberta', async () => {
      // Simula a corrida: entre a checagem do use case e a transação, outra
      // negociação concorrente já cobriu a parcela (RENEGOTIATED).
      tx.$queryRaw.mockResolvedValue([
        { id: 'inst-1', status: 'RENEGOTIATED' },
        { id: 'inst-2', status: 'PENDING' },
      ]);

      await expect(
        repository.createWithInstallments(
          { customerId: 'cst-1', createdById: 'usr-1', proposedAmount: 1200 },
          [
            { id: 'inst-1', amount: 1000, financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 500, financialTitleId: 'title-1' },
          ],
        ),
      ).rejects.toThrow(ResourceConflictException);

      expect(tx.negotiation.create).not.toHaveBeenCalled();
      expect(tx.negotiationInstallment.createMany).not.toHaveBeenCalled();
    });

    /**
     * Regressao de 22/09/2026. A guarda acima so olhava o STATUS das linhas
     * travadas — com `locked` vazio, `notOpen` tambem ficava vazio e a
     * verificacao passava como se estivesse tudo aberto.
     *
     * Medido com um cliente apontado para outro schema: duas negociacoes
     * concorrentes foram criadas sobre AS MESMAS parcelas, sem erro nenhum. A
     * causa pode ser outra (parcela apagada entre a leitura e a transacao, id
     * invalido), mas o efeito e sempre o mesmo: cobrar a mesma divida duas
     * vezes. Travar menos linhas do que pediu tem de falhar alto.
     */
    it('lanca quando o SELECT ... FOR UPDATE nao devolve NENHUMA linha', async () => {
      tx.$queryRaw.mockResolvedValue([]);

      await expect(
        repository.createWithInstallments(
          { customerId: 'cst-1', createdById: 'usr-1', proposedAmount: 1200 },
          [
            { id: 'inst-1', amount: 1000, financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 500, financialTitleId: 'title-1' },
          ],
        ),
      ).rejects.toThrow(ResourceConflictException);

      expect(tx.negotiation.create).not.toHaveBeenCalled();
      expect(tx.installment.updateMany).not.toHaveBeenCalled();
    });

    it('lanca quando trava so PARTE das parcelas, nomeando as que faltaram', async () => {
      tx.$queryRaw.mockResolvedValue([{ id: 'inst-1', status: 'PENDING' }]);

      await expect(
        repository.createWithInstallments(
          { customerId: 'cst-1', createdById: 'usr-1', proposedAmount: 1200 },
          [
            { id: 'inst-1', amount: 1000, financialTitleId: 'title-1' },
            { id: 'inst-2', amount: 500, financialTitleId: 'title-1' },
          ],
        ),
      ).rejects.toThrow(/inst-2/);

      expect(tx.negotiation.create).not.toHaveBeenCalled();
    });
  });
});
