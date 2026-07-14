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

  describe('createWithCharges', () => {
    it('cria 1 payment e N charges, cada uma com seus próprios eventos', async () => {
      tx.payment.create.mockResolvedValue({ id: 'payment-1' });
      tx.charge.create
        .mockResolvedValueOnce({ id: 'charge-1', paymentId: 'payment-1' })
        .mockResolvedValueOnce({ id: 'charge-2', paymentId: 'payment-1' });

      const result = await repository.createWithCharges({
        customerId: 'customer-1',
        negotiationId: 'negotiation-1',
        totalAmount: 200,
        gateway: 'ASAAS',
        charges: [
          { method: 'BOLETO', amount: 100, dueDate: new Date(), boletoUrl: 'https://boleto/1', negotiationChargePlanId: 'plan-1' },
          { method: 'BOLETO', amount: 100, dueDate: new Date(), boletoUrl: 'https://boleto/2', negotiationChargePlanId: 'plan-1' },
        ],
      });

      expect(tx.charge.create).toHaveBeenCalledTimes(2);
      expect(tx.charge.create).toHaveBeenNthCalledWith(1, {
        data: expect.objectContaining({ paymentId: 'payment-1', boletoUrl: 'https://boleto/1', negotiationChargePlanId: 'plan-1' }),
      });
      expect(tx.paymentEvent.createMany).toHaveBeenNthCalledWith(1, {
        data: [
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'CHARGE_CREATED' },
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'BOLETO_GENERATED' },
        ],
      });
      expect(tx.paymentEvent.createMany).toHaveBeenNthCalledWith(2, {
        data: [
          { paymentId: 'payment-1', chargeId: 'charge-2', type: 'CHARGE_CREATED' },
          { paymentId: 'payment-1', chargeId: 'charge-2', type: 'BOLETO_GENERATED' },
        ],
      });
      expect(result).toEqual({
        payment: { id: 'payment-1' },
        charges: [{ id: 'charge-1', paymentId: 'payment-1' }, { id: 'charge-2', paymentId: 'payment-1' }],
      });
    });

    it('não gera evento BOLETO_GENERATED para charges de cartão', async () => {
      tx.payment.create.mockResolvedValue({ id: 'payment-1' });
      tx.charge.create.mockResolvedValueOnce({ id: 'charge-1', paymentId: 'payment-1' });

      await repository.createWithCharges({
        customerId: 'customer-1',
        negotiationId: 'negotiation-1',
        totalAmount: 100,
        gateway: 'ASAAS',
        charges: [{ method: 'CREDIT_CARD', amount: 100, dueDate: new Date(), checkoutUrl: 'https://checkout', negotiationChargePlanId: 'plan-1' }],
      });

      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [{ paymentId: 'payment-1', chargeId: 'charge-1', type: 'CHARGE_CREATED' }],
      });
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
