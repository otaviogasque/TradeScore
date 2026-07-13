import { PaymentsRepository } from './payments.repository';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('PaymentsRepository', () => {
  let tx: {
    payment: { create: jest.Mock; findUnique: jest.Mock; findMany: jest.Mock; count: jest.Mock };
    charge: { create: jest.Mock };
    paymentEvent: { createMany: jest.Mock };
  };
  let prisma: { $transaction: jest.Mock; payment: any };
  let repository: PaymentsRepository;

  beforeEach(() => {
    tx = {
      payment: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
      charge: { create: jest.fn() },
      paymentEvent: { createMany: jest.fn() },
    };
    prisma = {
      $transaction: jest.fn((callback) => callback(tx)),
      payment: tx.payment,
    };
    repository = new PaymentsRepository(prisma as unknown as PrismaService);
  });

  describe('createWithCharge', () => {
    it('cria o payment, a charge e os eventos dentro de uma única transação', async () => {
      tx.payment.create.mockResolvedValue({ id: 'payment-1' });
      tx.charge.create.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1' });

      const result = await repository.createWithCharge({
        customerId: 'customer-1',
        negotiationId: 'negotiation-1',
        totalAmount: 100,
        charge: { method: 'PIX', amount: 100, dueDate: new Date() },
        chargeEvents: ['CHARGE_CREATED', 'PIX_GENERATED'],
      });

      expect(tx.payment.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ customerId: 'customer-1', negotiationId: 'negotiation-1' }) }),
      );
      expect(tx.charge.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ paymentId: 'payment-1', method: 'PIX' }) }),
      );
      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'CHARGE_CREATED' },
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'PIX_GENERATED' },
        ],
      });
      expect(result).toEqual({ payment: { id: 'payment-1' }, charge: { id: 'charge-1', paymentId: 'payment-1' } });
    });

    it('não chama createMany quando não há eventos', async () => {
      tx.payment.create.mockResolvedValue({ id: 'payment-1' });
      tx.charge.create.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1' });

      await repository.createWithCharge({
        customerId: 'customer-1',
        negotiationId: 'negotiation-1',
        totalAmount: 100,
        charge: { method: 'BOLETO', amount: 100, dueDate: new Date() },
        chargeEvents: [],
      });

      expect(tx.paymentEvent.createMany).not.toHaveBeenCalled();
    });
  });

  describe('findMany', () => {
    it('retorna dados e total paginados', async () => {
      tx.payment.findMany.mockResolvedValue([{ id: 'payment-1' }]);
      tx.payment.count.mockResolvedValue(1);

      const result = await repository.findMany({ customerId: 'customer-1' }, { skip: 0, take: 25 });

      expect(result).toEqual({ data: [{ id: 'payment-1' }], total: 1 });
    });
  });
});
