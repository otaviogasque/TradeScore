import { ChargesRepository } from './charges.repository';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('ChargesRepository', () => {
  let tx: {
    charge: { update: jest.Mock; count: jest.Mock; findUnique: jest.Mock; findUniqueOrThrow: jest.Mock; findMany: jest.Mock };
    payment: { update: jest.Mock; findUniqueOrThrow: jest.Mock };
    paymentEvent: { create: jest.Mock; createMany: jest.Mock };
    paymentAttempt: { count: jest.Mock; create: jest.Mock };
  };
  let prisma: { $transaction: jest.Mock; charge: any };
  let negotiationsRepository: { registerRecoveryTx: jest.Mock; reverseRecoveryTx: jest.Mock };
  let negotiationCompletionSideEffects: { handle: jest.Mock; reverseForRefund: jest.Mock };
  let repository: ChargesRepository;

  beforeEach(() => {
    tx = {
      charge: {
        update: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn(),
        // Status ANTERIOR da charge (antes do update) — por padrão PENDING; os
        // testes de estorno sobrescrevem para CONFIRMED.
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'charge-1', status: 'PENDING' }),
        // Cobranças do mesmo Payment (baixa por parcela). Vazio = Payment de uma
        // cobrança só, que abate o Payment inteiro como sempre.
        findMany: jest.fn().mockResolvedValue([]),
      },
      payment: {
        update: jest.fn(),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 100 }),
      },
      paymentEvent: { create: jest.fn(), createMany: jest.fn() },
      paymentAttempt: { count: jest.fn().mockResolvedValue(0), create: jest.fn() },
      negotiationInstallment: { findMany: jest.fn().mockResolvedValue([]) },
    } as any;
    prisma = {
      $transaction: jest.fn((callback) => callback(tx)),
      charge: { ...tx.charge, findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    };
    negotiationsRepository = {
      registerRecoveryTx: jest.fn().mockResolvedValue({ negotiation: { id: 'negotiation-1' }, justCompleted: false }),
      reverseRecoveryTx: jest.fn().mockResolvedValue({ negotiation: { id: 'negotiation-1', amountRecovered: 0 } }),
    };
    negotiationCompletionSideEffects = {
      handle: jest.fn().mockResolvedValue(undefined),
      reverseForRefund: jest.fn().mockResolvedValue(undefined),
    };
    repository = new ChargesRepository(
      prisma as unknown as PrismaService,
      negotiationsRepository as any,
      negotiationCompletionSideEffects as any,
    );
  });

  describe('findByIdWithCustomer', () => {
    it('busca a charge incluindo payment.customer', async () => {
      prisma.charge.findUnique = jest.fn().mockResolvedValue({ id: 'charge-1', payment: { customer: { name: 'Fulano' } } });

      const result = await repository.findByIdWithCustomer('charge-1');

      expect(prisma.charge.findUnique).toHaveBeenCalledWith({
        where: { id: 'charge-1' },
        include: { payment: { include: { customer: true } } },
      });
      expect(result).toEqual({ id: 'charge-1', payment: { customer: { name: 'Fulano' } } });
    });
  });

  describe('setCheckoutInfo', () => {
    it('grava externalChargeId e checkoutUrl sem tocar em status', async () => {
      prisma.charge.update.mockResolvedValue({ id: 'charge-1', externalChargeId: 'order-1', checkoutUrl: 'https://paypal.com/x' });

      const result = await repository.setCheckoutInfo('charge-1', { externalChargeId: 'order-1', checkoutUrl: 'https://paypal.com/x' });

      expect(prisma.charge.update).toHaveBeenCalledWith({
        where: { id: 'charge-1' },
        data: { externalChargeId: 'order-1', checkoutUrl: 'https://paypal.com/x' },
      });
      expect(result).toEqual({ id: 'charge-1', externalChargeId: 'order-1', checkoutUrl: 'https://paypal.com/x' });
    });
  });

  describe('linkSubscriptionCharges', () => {
    it('grava o subscriptionId em todas as charges e o checkoutUrl só na primeira', async () => {
      prisma.charge.updateMany = jest.fn().mockResolvedValue({ count: 3 });
      prisma.charge.update.mockResolvedValue({ id: 'charge-1', checkoutUrl: 'https://paypal.com/approve/sub-1' });

      const result = await repository.linkSubscriptionCharges(['charge-1', 'charge-2', 'charge-3'], {
        subscriptionId: 'sub-1',
        checkoutUrl: 'https://paypal.com/approve/sub-1',
      });

      expect(prisma.charge.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['charge-1', 'charge-2', 'charge-3'] } },
        data: { externalChargeId: 'sub-1' },
      });
      expect(prisma.charge.update).toHaveBeenCalledWith({
        where: { id: 'charge-1' },
        data: { checkoutUrl: 'https://paypal.com/approve/sub-1' },
      });
      expect(result).toEqual({ id: 'charge-1', checkoutUrl: 'https://paypal.com/approve/sub-1' });
    });
  });

  describe('findNextPendingBySubscriptionId', () => {
    it('busca a parcela pendente mais antiga dessa assinatura', async () => {
      prisma.charge.findFirst = jest.fn().mockResolvedValue({ id: 'charge-2', status: 'PENDING' });

      const result = await repository.findNextPendingBySubscriptionId('sub-1');

      expect(prisma.charge.findFirst).toHaveBeenCalledWith({
        where: { externalChargeId: 'sub-1', gateway: 'PAYPAL', status: 'PENDING' },
        orderBy: { dueDate: 'asc' },
      });
      expect(result).toEqual({ id: 'charge-2', status: 'PENDING' });
    });
  });

  describe('findAllPendingBySubscriptionId', () => {
    it('lista todas as parcelas ainda pendentes dessa assinatura', async () => {
      prisma.charge.findMany = jest.fn().mockResolvedValue([{ id: 'charge-2' }, { id: 'charge-3' }]);

      const result = await repository.findAllPendingBySubscriptionId('sub-1');

      expect(prisma.charge.findMany).toHaveBeenCalledWith({
        where: { externalChargeId: 'sub-1', gateway: 'PAYPAL', status: 'PENDING' },
        orderBy: { dueDate: 'asc' },
      });
      expect(result).toEqual([{ id: 'charge-2' }, { id: 'charge-3' }]);
    });
  });

  describe('linkCieloRecurringToken', () => {
    it('grava o cardToken nos ciclos PENDING restantes do plano, preservando metadata existente', async () => {
      prisma.charge.findMany = jest.fn().mockResolvedValue([
        { id: 'charge-2', metadata: { totalCycles: 3 } },
        { id: 'charge-3', metadata: { totalCycles: 3 } },
      ]);

      await repository.linkCieloRecurringToken('plan-1', 'token-abc', 'charge-1');

      expect(prisma.charge.findMany).toHaveBeenCalledWith({
        where: { negotiationChargePlanId: 'plan-1', gateway: 'CIELO', status: 'PENDING', id: { not: 'charge-1' } },
      });
      expect(prisma.charge.update).toHaveBeenCalledWith({
        where: { id: 'charge-2' },
        data: { metadata: { totalCycles: 3, cardToken: 'token-abc' } },
      });
      expect(prisma.charge.update).toHaveBeenCalledWith({
        where: { id: 'charge-3' },
        data: { metadata: { totalCycles: 3, cardToken: 'token-abc' } },
      });
    });
  });

  describe('findDueCieloRecurringCharges', () => {
    it('retorna só as charges Cielo pendentes, vencidas, que já têm cardToken', async () => {
      const now = new Date('2026-08-01');
      prisma.charge.findMany = jest.fn().mockResolvedValue([
        { id: 'charge-1', metadata: { cardToken: 'token-1' } },
        { id: 'charge-2', metadata: { totalCycles: 3 } },
        { id: 'charge-3', metadata: null },
      ]);

      const result = await repository.findDueCieloRecurringCharges(now);

      expect(prisma.charge.findMany).toHaveBeenCalledWith({
        where: { gateway: 'CIELO', status: 'PENDING', dueDate: { lte: now }, negotiationChargePlanId: { not: null } },
        include: { payment: { include: { customer: true } } },
        orderBy: { dueDate: 'asc' },
      });
      expect(result).toEqual([{ id: 'charge-1', metadata: { cardToken: 'token-1' } }]);
    });
  });

  describe('cancelPendingByPlanId', () => {
    it('cancela os ciclos PENDING restantes do plano e loga o evento de cada um', async () => {
      prisma.charge.findMany = jest.fn().mockResolvedValue([
        { id: 'charge-2', paymentId: 'payment-2' },
        { id: 'charge-3', paymentId: 'payment-3' },
      ]);

      await repository.cancelPendingByPlanId('plan-1', 'charge-1');

      expect(prisma.charge.findMany).toHaveBeenCalledWith({
        where: { negotiationChargePlanId: 'plan-1', status: 'PENDING', id: { not: 'charge-1' } },
      });
      expect(tx.charge.update).toHaveBeenCalledWith({ where: { id: 'charge-2' }, data: { status: 'CANCELLED' } });
      expect(tx.charge.update).toHaveBeenCalledWith({ where: { id: 'charge-3' }, data: { status: 'CANCELLED' } });
      expect(tx.paymentEvent.create).toHaveBeenCalledWith({
        data: { paymentId: 'payment-2', chargeId: 'charge-2', type: 'CHARGE_CANCELLED' },
      });
      expect(tx.paymentEvent.create).toHaveBeenCalledWith({
        data: { paymentId: 'payment-3', chargeId: 'charge-3', type: 'CHARGE_CANCELLED' },
      });
    });
  });

  describe('findByExternalChargeId', () => {
    it('busca a charge pelo id externo (usado pelo webhook da Asaas)', async () => {
      prisma.charge.findFirst = jest.fn().mockResolvedValue({ id: 'charge-1', externalChargeId: 'pay_1' });

      const result = await repository.findByExternalChargeId('pay_1');

      expect(prisma.charge.findFirst).toHaveBeenCalledWith({ where: { externalChargeId: 'pay_1' } });
      expect(result).toEqual({ id: 'charge-1', externalChargeId: 'pay_1' });
    });
  });

  describe('linkToPlan', () => {
    it('associa a charge ao plano de cobrança da negociação', async () => {
      prisma.charge.update.mockResolvedValue({ id: 'charge-1', negotiationChargePlanId: 'plan-1' });

      const result = await repository.linkToPlan('charge-1', 'plan-1');

      expect(prisma.charge.update).toHaveBeenCalledWith({
        where: { id: 'charge-1' },
        data: { negotiationChargePlanId: 'plan-1' },
      });
      expect(result).toEqual({ id: 'charge-1', negotiationChargePlanId: 'plan-1' });
    });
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

  describe('findActiveByIdempotencyKey', () => {
    it('busca excluindo CANCELLED/EXPIRED/FAILED, ordenado pela mais recente', async () => {
      prisma.charge.findFirst.mockResolvedValue({ id: 'charge-1' });

      const result = await repository.findActiveByIdempotencyKey('key-1');

      expect(prisma.charge.findFirst).toHaveBeenCalledWith({
        where: { idempotencyKey: 'key-1', status: { notIn: ['CANCELLED', 'EXPIRED', 'FAILED'] } },
        orderBy: { createdAt: 'desc' },
      });
      expect(result).toEqual({ id: 'charge-1' });
    });
  });

  describe('confirmManual', () => {
    it('marca a charge como CONFIRMED, confirma o payment e loga o evento com quem confirmou', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ id: 'payment-1', status: 'PENDING' });

      const result = await repository.confirmManual('charge-1', 'user-1');

      expect(tx.charge.update).toHaveBeenCalledWith({ where: { id: 'charge-1' }, data: { status: 'CONFIRMED' } });
      expect(tx.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'payment-1' }, data: expect.objectContaining({ status: 'CONFIRMED' }) }),
      );
      expect(tx.paymentEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          paymentId: 'payment-1',
          chargeId: 'charge-1',
          type: 'PAYMENT_CONFIRMED',
          payload: expect.objectContaining({ confirmedManuallyBy: 'user-1' }),
        }),
      });
      expect(result).toEqual({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
    });

    it('não atualiza o payment de novo quando já está CONFIRMED', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ id: 'payment-1', status: 'CONFIRMED' });

      await repository.confirmManual('charge-1', 'user-1');

      expect(tx.payment.update).not.toHaveBeenCalled();
    });
  });

  describe('applyStatusFromGateway', () => {
    it('confirma o payment quando status é CONFIRMED e o payment ainda não estava confirmado', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ id: 'payment-1', status: 'PENDING' });

      await repository.applyStatusFromGateway('charge-1', 'CONFIRMED', { raw: true });

      expect(tx.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'payment-1' }, data: expect.objectContaining({ status: 'CONFIRMED' }) }),
      );
      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'WEBHOOK_RECEIVED', payload: { raw: true } },
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'PAYMENT_CONFIRMED', payload: { raw: true } },
        ],
      });
    });

    it('não atualiza o payment de novo quando já está CONFIRMED', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ id: 'payment-1', status: 'CONFIRMED' });

      await repository.applyStatusFromGateway('charge-1', 'CONFIRMED', { raw: true });

      expect(tx.payment.update).not.toHaveBeenCalled();
      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [{ paymentId: 'payment-1', chargeId: 'charge-1', type: 'WEBHOOK_RECEIVED', payload: { raw: true } }],
      });
    });

    it('cascade CANCELLED ao payment quando não sobra outra cobrança ativa', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CANCELLED' });
      tx.charge.count.mockResolvedValue(0);

      await repository.applyStatusFromGateway('charge-1', 'CANCELLED', { raw: true });

      expect(tx.payment.update).toHaveBeenCalledWith({ where: { id: 'payment-1' }, data: { status: 'CANCELLED' } });
      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'WEBHOOK_RECEIVED', payload: { raw: true } },
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'CHARGE_CANCELLED', payload: { raw: true } },
        ],
      });
    });

    it('não cascade ao payment quando ainda existe outra cobrança ativa, mas ainda loga o evento da charge', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'EXPIRED' });
      tx.charge.count.mockResolvedValue(1);

      await repository.applyStatusFromGateway('charge-1', 'EXPIRED', { raw: true });

      expect(tx.payment.update).not.toHaveBeenCalled();
      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'WEBHOOK_RECEIVED', payload: { raw: true } },
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'PAYMENT_ATTEMPT_FAILED', payload: { raw: true } },
        ],
      });
    });
  });

  describe('estorno (REFUNDED) reverte amountRecovered e comissão', () => {
    it('reverte a negociação e a comissão quando uma Charge que ESTAVA CONFIRMED é estornada', async () => {
      tx.charge.findUniqueOrThrow.mockResolvedValue({ id: 'charge-1', status: 'CONFIRMED', amount: 100, metadata: null });
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'REFUNDED' });
      tx.charge.count.mockResolvedValue(0);
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'CONFIRMED', negotiationId: 'negotiation-1', totalAmount: 100 });
      negotiationsRepository.reverseRecoveryTx.mockResolvedValue({
        negotiation: { id: 'negotiation-1', amountRecovered: 400 },
      });

      await repository.applyStatusFromGateway('charge-1', 'REFUNDED', { raw: true });

      expect(negotiationsRepository.reverseRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 100, 100);
      expect(negotiationCompletionSideEffects.reverseForRefund).toHaveBeenCalledWith('negotiation-1', 400);
      expect(tx.payment.update).toHaveBeenCalledWith({ where: { id: 'payment-1' }, data: { status: 'REFUNDED' } });
      expect(tx.paymentEvent.createMany).toHaveBeenCalledWith({
        data: [
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'WEBHOOK_RECEIVED', payload: { raw: true } },
          { paymentId: 'payment-1', chargeId: 'charge-1', type: 'PAYMENT_REFUNDED', payload: { raw: true } },
        ],
      });
    });

    it('NÃO reverte nada quando a Charge estornada nunca tinha sido CONFIRMED (nada a reverter)', async () => {
      tx.charge.findUniqueOrThrow.mockResolvedValue({ id: 'charge-1', status: 'PENDING' });
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'REFUNDED' });
      tx.charge.count.mockResolvedValue(0);

      await repository.applyStatusFromGateway('charge-1', 'REFUNDED', { raw: true });

      expect(negotiationsRepository.reverseRecoveryTx).not.toHaveBeenCalled();
      expect(negotiationCompletionSideEffects.reverseForRefund).not.toHaveBeenCalled();
    });
  });

  describe('baixa de negociação ao confirmar pagamento (applyStatusFromGateway/confirmManual/registerAttempt)', () => {
    it('applyStatusFromGateway registra a recuperação na negociação quando o payment confirma pela primeira vez', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 100 });

      await repository.applyStatusFromGateway('charge-1', 'CONFIRMED', { raw: true });

      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 100, 100);
    });

    it('pagamento em moeda estrangeira abate o equivalente em R$, não o valor do link', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({
        status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 200, currency: 'USD', totalAmountBrl: 1050,
      });

      await repository.applyStatusFromGateway('charge-1', 'CONFIRMED', { raw: true });

      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 1050, 1050);
    });

    it('pagamento estrangeiro sem equivalente gravado (anterior à coluna) mantém o comportamento antigo', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({
        status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 200, currency: 'USD', totalAmountBrl: null,
      });

      await repository.applyStatusFromGateway('charge-1', 'CONFIRMED', { raw: true });

      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 200, 200);
    });

    it('applyStatusFromGateway NÃO registra recuperação de novo quando a charge já estava CONFIRMED (webhook duplicado)', async () => {
      tx.charge.findUniqueOrThrow.mockResolvedValue({ id: 'charge-1', status: 'CONFIRMED' });
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'CONFIRMED', negotiationId: 'negotiation-1', totalAmount: 100 });

      await repository.applyStatusFromGateway('charge-1', 'CONFIRMED', { raw: true });

      expect(negotiationsRepository.registerRecoveryTx).not.toHaveBeenCalled();
    });

    it('dispara os efeitos colaterais de conclusão quando a recuperação completa a negociação', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 100 });
      negotiationsRepository.registerRecoveryTx.mockResolvedValue({
        negotiation: { id: 'negotiation-1', status: 'COMPLETED' },
        justCompleted: true,
      });

      await repository.applyStatusFromGateway('charge-1', 'CONFIRMED', { raw: true });

      expect(negotiationCompletionSideEffects.handle).toHaveBeenCalledWith(
        { id: 'negotiation-1', status: 'COMPLETED' },
        'concluido',
      );
    });

    it('não dispara efeitos colaterais quando a negociação ainda não foi completamente recuperada', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 100 });

      await repository.applyStatusFromGateway('charge-1', 'CONFIRMED', { raw: true });

      expect(negotiationCompletionSideEffects.handle).not.toHaveBeenCalled();
    });

    it('dispara os efeitos de "acordado" quando o primeiro pagamento fecha o acordo sem quitar', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 100 });
      negotiationsRepository.registerRecoveryTx.mockResolvedValue({
        negotiation: { id: 'negotiation-1', status: 'AGREED' },
        justCompleted: false,
        justAgreed: true,
      });

      await repository.applyStatusFromGateway('charge-1', 'CONFIRMED', { raw: true });

      expect(negotiationCompletionSideEffects.handle).toHaveBeenCalledWith(
        { id: 'negotiation-1', status: 'AGREED' },
        'acordado',
      );
    });

    it('confirmManual também registra a recuperação na negociação', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 250 });

      await repository.confirmManual('charge-1', 'user-1');

      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 250, 250);
    });

    it('registerAttempt também registra a recuperação quando a tentativa confirma o payment', async () => {
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 80 });

      await repository.registerAttempt('charge-1', { attemptStatus: 'SUCCEEDED' });

      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 80, 80);
    });

    it('registerAttempt NÃO registra recuperação quando a charge já estava CONFIRMED', async () => {
      tx.charge.findUniqueOrThrow.mockResolvedValue({ id: 'charge-1', status: 'CONFIRMED' });
      tx.charge.update.mockResolvedValue({ id: 'charge-1', paymentId: 'payment-1', status: 'CONFIRMED' });
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'CONFIRMED', negotiationId: 'negotiation-1', totalAmount: 80 });

      await repository.registerAttempt('charge-1', { attemptStatus: 'SUCCEEDED' });

      expect(negotiationsRepository.registerRecoveryTx).not.toHaveBeenCalled();
      expect(tx.payment.update).not.toHaveBeenCalled();
    });
  });

  describe('baixa por parcela (Payment parcelado)', () => {
    const parcela = (id: string, status: string, metadata: unknown = null) => ({
      id, paymentId: 'payment-1', status, amount: 333.33, metadata,
    });

    it('a 1ª parcela paga de um boleto 3x abate só a própria fatia, não o Payment inteiro', async () => {
      tx.charge.update.mockResolvedValue(parcela('c1', 'CONFIRMED'));
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 1000 });
      tx.charge.findMany.mockResolvedValue([parcela('c1', 'CONFIRMED'), parcela('c2', 'PENDING'), parcela('c3', 'PENDING')]);

      await repository.applyStatusFromGateway('c1', 'CONFIRMED', { raw: true });

      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 333.33, 333.33);
      expect(tx.charge.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { metadata: { recoveredBrl: 333.33 } } });
    });

    it('parcela seguinte com o Payment já CONFIRMED também abate (antes não abatia nada)', async () => {
      tx.charge.update.mockResolvedValue(parcela('c2', 'CONFIRMED'));
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'CONFIRMED', negotiationId: 'negotiation-1', totalAmount: 1000 });
      tx.charge.findMany.mockResolvedValue([
        parcela('c1', 'CONFIRMED', { recoveredBrl: 333.33 }), parcela('c2', 'CONFIRMED'), parcela('c3', 'PENDING'),
      ]);

      await repository.applyStatusFromGateway('c2', 'CONFIRMED', { raw: true });

      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 333.33, 333.33);
      expect(tx.payment.update).not.toHaveBeenCalled();
    });

    it('a última parcela fecha os centavos do arredondamento (1000 = 333,33 + 333,33 + 333,34)', async () => {
      tx.charge.update.mockResolvedValue(parcela('c3', 'CONFIRMED'));
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'CONFIRMED', negotiationId: 'negotiation-1', totalAmount: 1000 });
      tx.charge.findMany.mockResolvedValue([
        parcela('c1', 'CONFIRMED', { recoveredBrl: 333.33 }),
        parcela('c2', 'CONFIRMED', { recoveredBrl: 333.33 }),
        parcela('c3', 'CONFIRMED'),
      ]);

      await repository.confirmManual('c3', 'user-1');

      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 333.34, 333.34);
    });

    it('Payment confirmado antes da baixa por parcela (parcela paga sem recoveredBrl) não abate de novo', async () => {
      tx.charge.update.mockResolvedValue(parcela('c2', 'CONFIRMED'));
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'CONFIRMED', negotiationId: 'negotiation-1', totalAmount: 1000 });
      tx.charge.findMany.mockResolvedValue([parcela('c1', 'CONFIRMED'), parcela('c2', 'CONFIRMED'), parcela('c3', 'PENDING')]);

      await repository.applyStatusFromGateway('c2', 'CONFIRMED', { raw: true });

      expect(negotiationsRepository.registerRecoveryTx).not.toHaveBeenCalled();
      expect(tx.charge.update).toHaveBeenCalledWith({ where: { id: 'c2' }, data: { metadata: { recoveredBrl: 0 } } });
    });

    it('estorno de uma parcela devolve só o que ela abateu', async () => {
      tx.charge.findUniqueOrThrow.mockResolvedValue(parcela('c1', 'CONFIRMED', { recoveredBrl: 333.33 }));
      tx.charge.update.mockResolvedValue(parcela('c1', 'REFUNDED'));
      tx.charge.count.mockResolvedValue(2);
      tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'CONFIRMED', negotiationId: 'negotiation-1', totalAmount: 1000 });

      await repository.applyStatusFromGateway('c1', 'REFUNDED', { raw: true });

      expect(negotiationsRepository.reverseRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 333.33, 333.33);
    });
  });

  describe('adiantamento de parcelas confirmado', () => {
    const advance = {
      id: 'adv-1', paymentId: 'payment-adv', status: 'CONFIRMED', amount: 950,
      metadata: { advance: { chargeIds: ['c9', 'c10'], faceValueBrl: 1000, discountBrl: 50, discountPercent: 5 } },
    };
    const coberta = (id: string, status: string) => ({ id, paymentId: 'payment-boleto', status, amount: 500, metadata: null, dueDate: new Date() });

    beforeEach(() => {
      tx.charge.update.mockImplementation(({ where }: any) => Promise.resolve(where.id === 'adv-1' ? advance : { id: where.id }));
      tx.payment.findUniqueOrThrow.mockImplementation(({ where }: any) =>
        Promise.resolve(
          where.id === 'payment-adv'
            ? { id: 'payment-adv', status: 'PENDING', negotiationId: 'negotiation-1', totalAmount: 950 }
            : { id: 'payment-boleto', status: 'CONFIRMED', negotiationId: 'negotiation-1', totalAmount: 5000 },
        ),
      );
    });

    it('cancela as parcelas cobertas e amortiza o valor de face (1000), recuperando o que entrou (950)', async () => {
      let c9 = coberta('c9', 'PENDING');
      let c10 = coberta('c10', 'PENDING');
      tx.charge.findMany.mockImplementation(({ where }: any) => {
        if (where.id) return Promise.resolve([c9, c10]);
        // irmãs do boleto 10x: 8 pagas (500 cada) + as duas cobertas, refletindo o cancelamento
        const pagas = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, paymentId: 'payment-boleto', status: 'CONFIRMED', amount: 500, metadata: { recoveredBrl: 500 } }));
        return Promise.resolve([...pagas, c9, c10]);
      });
      tx.charge.update.mockImplementation(({ where, data }: any) => {
        if (where.id === 'c9') c9 = { ...c9, ...data };
        if (where.id === 'c10') c10 = { ...c10, ...data };
        return Promise.resolve(where.id === 'adv-1' ? advance : { id: where.id });
      });

      await repository.applyStatusFromGateway('adv-1', 'CONFIRMED', { raw: true });

      expect(tx.charge.update).toHaveBeenCalledWith({
        where: { id: 'c9' },
        data: { status: 'CANCELLED', metadata: { advancedBy: 'adv-1' } },
      });
      expect(tx.charge.update).toHaveBeenCalledWith({
        where: { id: 'c10' },
        data: { status: 'CANCELLED', metadata: { advancedBy: 'adv-1' } },
      });
      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 950, 1000);
      expect(tx.charge.update).toHaveBeenCalledWith({
        where: { id: 'adv-1' },
        data: {
          metadata: expect.objectContaining({
            recoveredBrl: 950,
            advanceSettlement: { cancelledChargeIds: ['c9', 'c10'], amortizedBrl: 1000 },
          }),
        },
      });
      // Payment do boleto tinha parcelas pagas: continua CONFIRMED.
      expect(tx.payment.update).not.toHaveBeenCalledWith({ where: { id: 'payment-boleto' }, data: { status: 'CANCELLED' } });
    });

    it('parcela coberta que o cliente pagou por fora não é cancelada; amortiza só o resto + desconto proporcional', async () => {
      const c9Paga = { ...coberta('c9', 'CONFIRMED'), metadata: { recoveredBrl: 500 } };
      const pagas = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, paymentId: 'payment-boleto', status: 'CONFIRMED', amount: 500, metadata: { recoveredBrl: 500 } }));
      tx.charge.findMany.mockImplementation(({ where }: any) =>
        Promise.resolve(
          where.id
            ? [c9Paga, coberta('c10', 'PENDING')]
            : [...pagas, c9Paga, { ...coberta('c10', 'CANCELLED'), metadata: { advancedBy: 'adv-1' } }],
        ),
      );

      await repository.applyStatusFromGateway('adv-1', 'CONFIRMED', { raw: true });

      expect(tx.charge.update).not.toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'c9' } }));
      // face coberta 500 + entrou 950 - preço da metade coberta (475) = 975 (= 950 + 25 de desconto)
      expect(negotiationsRepository.registerRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 950, 975);
    });

    it('estorno do adiantamento devolve o recuperado (950) e volta o saldo pelo amortizado (1000)', async () => {
      tx.charge.findUniqueOrThrow.mockResolvedValue({
        ...advance,
        metadata: { ...advance.metadata, recoveredBrl: 950, advanceSettlement: { cancelledChargeIds: ['c9', 'c10'], amortizedBrl: 1000 } },
      });
      tx.charge.update.mockResolvedValue({ ...advance, status: 'REFUNDED' });

      await repository.applyStatusFromGateway('adv-1', 'REFUNDED', { raw: true });

      expect(negotiationsRepository.reverseRecoveryTx).toHaveBeenCalledWith(tx, 'negotiation-1', 950, 1000);
    });
  });
});
