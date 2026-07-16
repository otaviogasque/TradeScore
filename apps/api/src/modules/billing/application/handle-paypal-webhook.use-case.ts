import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import { PaypalWebhookHeaders, PaypalWebhooksAdapter } from '../infra/paypal-webhooks.adapter';

interface PaypalWebhookEvent {
  event_type: string;
  resource?: {
    id?: string;
    billing_agreement_id?: string;
  };
}

const SUBSCRIPTION_TERMINAL_EVENTS = new Set([
  'BILLING.SUBSCRIPTION.CANCELLED',
  'BILLING.SUBSCRIPTION.SUSPENDED',
  'BILLING.SUBSCRIPTION.EXPIRED',
]);

// Única forma de saber que uma parcela mensal de uma assinatura PayPal foi paga —
// diferente de Asaas/Cielo, o pagamento acontece de forma assíncrona, iniciado pelo
// PayPal, não por uma ação do operador/cliente que já teria a resposta na hora.
@Injectable()
export class HandlePaypalWebhookUseCase {
  private readonly logger = new Logger(HandlePaypalWebhookUseCase.name);

  constructor(
    private readonly paypalWebhooks: PaypalWebhooksAdapter,
    private readonly chargesRepository: ChargesRepository,
  ) {}

  async execute(headers: PaypalWebhookHeaders, event: PaypalWebhookEvent) {
    const isValid = await this.paypalWebhooks.verifySignature(headers, event);
    if (!isValid) {
      throw new UnauthorizedException('Assinatura do webhook do PayPal inválida.');
    }

    if (event.event_type === 'PAYMENT.SALE.COMPLETED') {
      return this.handlePaymentCompleted(event);
    }

    if (SUBSCRIPTION_TERMINAL_EVENTS.has(event.event_type)) {
      return this.handleSubscriptionTerminated(event);
    }

    this.logger.log(`Evento do PayPal ignorado (sem tratamento): ${event.event_type}`);
    return { handled: false };
  }

  private async handlePaymentCompleted(event: PaypalWebhookEvent) {
    const subscriptionId = event.resource?.billing_agreement_id;
    if (!subscriptionId) return { handled: false };

    const charge = await this.chargesRepository.findNextPendingBySubscriptionId(subscriptionId);
    if (!charge) {
      this.logger.warn(`PAYMENT.SALE.COMPLETED pra assinatura ${subscriptionId}, mas nenhuma parcela pendente encontrada.`);
      return { handled: false };
    }

    await this.chargesRepository.applyStatusFromGateway(
      charge.id,
      'CONFIRMED',
      event as unknown as Prisma.InputJsonValue,
    );
    return { handled: true, chargeId: charge.id };
  }

  private async handleSubscriptionTerminated(event: PaypalWebhookEvent) {
    const subscriptionId = event.resource?.id;
    if (!subscriptionId) return { handled: false };

    const pendingCharges = await this.chargesRepository.findAllPendingBySubscriptionId(subscriptionId);
    await Promise.all(
      pendingCharges.map((charge) =>
        this.chargesRepository.applyStatusFromGateway(
          charge.id,
          'CANCELLED',
          event as unknown as Prisma.InputJsonValue,
        ),
      ),
    );
    return { handled: true, cancelledCount: pendingCharges.length };
  }
}
