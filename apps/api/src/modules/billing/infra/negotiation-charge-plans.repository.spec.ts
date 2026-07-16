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
