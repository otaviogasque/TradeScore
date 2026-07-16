import { UnauthorizedException } from '@nestjs/common';
import { HandlePaypalWebhookUseCase } from './handle-paypal-webhook.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { PaypalWebhooksAdapter } from '../infra/paypal-webhooks.adapter';

describe('HandlePaypalWebhookUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let paypalWebhooks: Partial<PaypalWebhooksAdapter>;
  let useCase: HandlePaypalWebhookUseCase;

  const headers = {
    transmissionId: 't-1',
    transmissionTime: '2026-07-16T00:00:00Z',
    certUrl: 'https://api.paypal.com/cert',
    authAlgo: 'SHA256withRSA',
    transmissionSig: 'sig',
  };

  beforeEach(() => {
    chargesRepository = {
      findNextPendingBySubscriptionId: jest.fn(),
      findAllPendingBySubscriptionId: jest.fn(),
      applyStatusFromGateway: jest.fn(),
    };
    paypalWebhooks = { verifySignature: jest.fn().mockResolvedValue(true) };
    useCase = new HandlePaypalWebhookUseCase(
      paypalWebhooks as PaypalWebhooksAdapter,
      chargesRepository as ChargesRepository,
    );
  });

  it('rejeita quando a assinatura do webhook é inválida', async () => {
    (paypalWebhooks.verifySignature as jest.Mock).mockResolvedValue(false);

    await expect(
      useCase.execute(headers, { event_type: 'PAYMENT.SALE.COMPLETED' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(chargesRepository.findNextPendingBySubscriptionId).not.toHaveBeenCalled();
  });

  it('ignora eventos sem tratamento definido', async () => {
    const result = await useCase.execute(headers, { event_type: 'BILLING.SUBSCRIPTION.ACTIVATED' });

    expect(result).toEqual({ handled: false });
  });

  describe('PAYMENT.SALE.COMPLETED', () => {
    it('resolve a próxima parcela pendente da assinatura como CONFIRMED', async () => {
      (chargesRepository.findNextPendingBySubscriptionId as jest.Mock).mockResolvedValue({ id: 'charge-2' });

      const event = { event_type: 'PAYMENT.SALE.COMPLETED', resource: { billing_agreement_id: 'sub-1' } };
      const result = await useCase.execute(headers, event);

      expect(chargesRepository.findNextPendingBySubscriptionId).toHaveBeenCalledWith('sub-1');
      expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith('charge-2', 'CONFIRMED', event);
      expect(result).toEqual({ handled: true, chargeId: 'charge-2' });
    });

    it('não faz nada se não houver parcela pendente pra essa assinatura', async () => {
      (chargesRepository.findNextPendingBySubscriptionId as jest.Mock).mockResolvedValue(null);

      const result = await useCase.execute(headers, {
        event_type: 'PAYMENT.SALE.COMPLETED',
        resource: { billing_agreement_id: 'sub-1' },
      });

      expect(chargesRepository.applyStatusFromGateway).not.toHaveBeenCalled();
      expect(result).toEqual({ handled: false });
    });
  });

  describe('eventos de assinatura terminada', () => {
    it.each(['BILLING.SUBSCRIPTION.CANCELLED', 'BILLING.SUBSCRIPTION.SUSPENDED', 'BILLING.SUBSCRIPTION.EXPIRED'])(
      'cancela todas as parcelas pendentes no evento %s',
      async (eventType) => {
        (chargesRepository.findAllPendingBySubscriptionId as jest.Mock).mockResolvedValue([
          { id: 'charge-2' },
          { id: 'charge-3' },
        ]);

        const event = { event_type: eventType, resource: { id: 'sub-1' } };
        const result = await useCase.execute(headers, event);

        expect(chargesRepository.findAllPendingBySubscriptionId).toHaveBeenCalledWith('sub-1');
        expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith('charge-2', 'CANCELLED', event);
        expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith('charge-3', 'CANCELLED', event);
        expect(result).toEqual({ handled: true, cancelledCount: 2 });
      },
    );
  });
});
