import { NegotiationChargePlansRepository } from './negotiation-charge-plans.repository';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('NegotiationChargePlansRepository', () => {
  let prisma: { negotiationChargePlan: { create: jest.Mock; update: jest.Mock; findUnique: jest.Mock } };
  let repository: NegotiationChargePlansRepository;

  beforeEach(() => {
    prisma = { negotiationChargePlan: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() } };
    repository = new NegotiationChargePlansRepository(prisma as unknown as PrismaService);
  });

  describe('findById', () => {
    it('busca o plano pelo id', async () => {
      prisma.negotiationChargePlan.findUnique.mockResolvedValue({ id: 'plan-1', negotiationId: 'neg-1' });

      const result = await repository.findById('plan-1');

      expect(prisma.negotiationChargePlan.findUnique).toHaveBeenCalledWith({ where: { id: 'plan-1' } });
      expect(result).toEqual({ id: 'plan-1', negotiationId: 'neg-1' });
    });
  });

  describe('create', () => {
    it('cria o plano com os dados informados', async () => {
      prisma.negotiationChargePlan.create.mockResolvedValue({ id: 'plan-1', status: 'PENDING' });

      const input = {
        negotiationId: 'neg-1',
        method: 'BOLETO' as const,
        totalValue: 1000,
        installments: 1,
        firstDueDate: new Date('2026-08-01'),
      };
      const result = await repository.create(input);

      expect(prisma.negotiationChargePlan.create).toHaveBeenCalledWith({ data: input });
      expect(result).toEqual({ id: 'plan-1', status: 'PENDING' });
    });
  });

  describe('createClaimingNegotiation (OBS-002)', () => {
    const input = {
      negotiationId: 'neg-1',
      method: 'BOLETO' as const,
      totalValue: 1000,
      installments: 1,
      firstDueDate: new Date('2026-08-01'),
    };
    let tx: { $queryRaw: jest.Mock; negotiationChargePlan: { findMany: jest.Mock; create: jest.Mock } };

    beforeEach(() => {
      tx = {
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'neg-1' }]),
        negotiationChargePlan: {
          findMany: jest.fn().mockResolvedValue([]),
          create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'plan-x', ...data })),
        },
      };
      (prisma as any).$transaction = jest.fn((fn) => fn(tx));
    });

    it('trava a negociação, aplica a regra sobre os planos relidos e cria todos dentro da transação', async () => {
      const assertLivre = jest.fn();
      const result = await repository.createClaimingNegotiation('neg-1', [input, { ...input, method: 'PIX' as const }], assertLivre);

      const sql = (tx.$queryRaw.mock.calls[0][0] as TemplateStringsArray).join('?');
      expect(sql).toMatch(/FOR UPDATE/);
      expect(tx.negotiationChargePlan.findMany).toHaveBeenCalledWith({ where: { negotiationId: 'neg-1' } });
      expect(assertLivre).toHaveBeenCalledWith([]);
      expect(tx.negotiationChargePlan.create).toHaveBeenCalledTimes(2);
      expect(result).toHaveLength(2);
      // A regra roda antes de qualquer criação.
      expect(assertLivre.mock.invocationCallOrder[0]).toBeLessThan(tx.negotiationChargePlan.create.mock.invocationCallOrder[0]);
    });

    it('regra recusando: nada é criado', async () => {
      const assertLivre = jest.fn(() => {
        throw new Error('ocupada');
      });
      await expect(repository.createClaimingNegotiation('neg-1', [input], assertLivre)).rejects.toThrow('ocupada');
      expect(tx.negotiationChargePlan.create).not.toHaveBeenCalled();
    });

    it('negociação não travada (não encontrada / schema errado): falha alto, sem criar', async () => {
      tx.$queryRaw.mockResolvedValue([]);
      const assertLivre = jest.fn();
      await expect(repository.createClaimingNegotiation('neg-1', [input], assertLivre)).rejects.toThrow(/reservar a negociação/);
      expect(assertLivre).not.toHaveBeenCalled();
      expect(tx.negotiationChargePlan.create).not.toHaveBeenCalled();
    });
  });

  describe('updateStatus', () => {
    it('atualiza o status do plano', async () => {
      prisma.negotiationChargePlan.update.mockResolvedValue({ id: 'plan-1', status: 'GENERATED' });

      const result = await repository.updateStatus('plan-1', 'GENERATED');

      expect(prisma.negotiationChargePlan.update).toHaveBeenCalledWith({
        where: { id: 'plan-1' },
        data: { status: 'GENERATED' },
      });
      expect(result).toEqual({ id: 'plan-1', status: 'GENERATED' });
    });
  });
});
