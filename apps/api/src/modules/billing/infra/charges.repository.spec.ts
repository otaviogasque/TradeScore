import { ChargesRepository } from './charges.repository';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('ChargesRepository', () => {
  let tx: {
    charge: { update: jest.Mock; count: jest.Mock; findUnique: jest.Mock };
    payment: { update: jest.Mock };
    paymentEvent: { create: jest.Mock; createMany: jest.Mock };
    paymentAttempt: { count: jest.Mock; create: jest.Mock };
  };
  let prisma: { $transaction: jest.Mock; charge: any };
  let repository: ChargesRepository;

  beforeEach(() => {
    tx = {
      charge: { update: jest.fn(), count: jest.fn().mockResolvedValue(0), findUnique: jest.fn() },
      payment: { update: jest.fn() },
      paymentEvent: { create: jest.fn(), createMany: jest.fn() },
      paymentAttempt: { count: jest.fn().mockResolvedValue(0), create: jest.fn() },
    };
    prisma = {
      $transaction: jest.fn((callback) => callback(tx)),
      charge: tx.charge,
    };
    repository = new ChargesRepository(prisma as unknown as PrismaService);
  });

  describe('cancel', () => {
    it('cancela a charge e propaga CANCELLED para o payment quando não sobra cobrança ativa', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CANCELLED' });
      tx.charge.count.mockResolvedValue(0);

      await repository.cancel('charge-1');

      expect(tx.charge.update).toHaveBeenCalledWith({ where: { id: 'charge-1' }, data: { status: 'CANCELLED' } });
      expect(tx.payment.update).toHaveBeenCalledWith({ where: { id: 'payment-1' }, data: { status: 'CANCELLED' } });
      expect(tx.paymentEvent.create).toHaveBeenCalledWith({
        data: { paymentId: 'payment-1', chargeId: 'charge-1', type: 'CHARGE_CANCELLED' },
      });
    });

    it('não propaga para o payment quando ainda existe outra cobrança ativa', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CANCELLED' });
      tx.charge.count.mockResolvedValue(1);

      await repository.cancel('charge-1');

      expect(tx.payment.update).not.toHaveBeenCalled();
    });
  });

  describe('registerAttempt', () => {
    it('registra a tentativa, atualiza a charge para CONFIRMED e confirma o payment quando SUCCEEDED', async () => {
      tx.paymentAttempt.count.mockResolvedValue(1);
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });

      await repository.registerAttempt('charge-1', { attemptStatus: 'SUCCEEDED' });

      expect(tx.paymentAttempt.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ chargeId: 'charge-1', attemptNumber: 2, status: 'SUCCEEDED' }) }),
      );
      expect(tx.charge.update).toHaveBeenCalledWith({ where: { id: 'charge-1' }, data: { status: 'CONFIRMED' } });
      expect(tx.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'payment-1' }, data: expect.objectContaining({ status: 'CONFIRMED' }) }),
      );
      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'WEBHOOK_RECEIVED' },
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'PAYMENT_CONFIRMED' },
        ],
      });
    });

    it('mantém a charge PENDING para permitir nova tentativa quando REJECTED, sem tocar o payment', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'PENDING' });

      await repository.registerAttempt('charge-1', { attemptStatus: 'REJECTED' });

      expect(tx.charge.update).toHaveBeenCalledWith({ where: { id: 'charge-1' }, data: { status: 'PENDING' } });
      expect(tx.payment.update).not.toHaveBeenCalled();
      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [{ paymentId: 'payment-1', chargeId: 'charge-1', type: 'WEBHOOK_RECEIVED' }],
      });
    });

    it('marca a charge como FAILED e propaga FAILED ao payment quando ERROR e não sobra cobrança ativa', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'FAILED' });
      tx.charge.count.mockResolvedValue(0);

      await repository.registerAttempt('charge-1', { attemptStatus: 'ERROR', errorCode: 'E1', errorMessage: 'falhou' });

      expect(tx.payment.update).toHaveBeenCalledWith({ where: { id: 'payment-1' }, data: { status: 'FAILED' } });
      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'WEBHOOK_RECEIVED' },
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'PAYMENT_ATTEMPT_FAILED' },
        ],
      });
    });
  });
});
