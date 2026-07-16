import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ChargeStatus, Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import {
  PAYMENT_GATEWAY_ADAPTER,
  PaymentGatewayAdapter,
} from '../domain/payment-gateway.adapter';
import { mapAsaasErrorToHttpException } from '../../../infra/asaas/asaas-errors';
import { PaypalOrdersAdapter } from '../infra/paypal-orders.adapter';
import { PaypalSubscriptionsAdapter } from '../infra/paypal-subscriptions.adapter';
import { mapPaypalErrorToHttpException } from '../../../infra/paypal/paypal-errors';

@Injectable()
export class RefreshChargeStatusUseCase {
  constructor(
    private readonly chargesRepository: ChargesRepository,
    @Inject(PAYMENT_GATEWAY_ADAPTER)
    private readonly gateway: PaymentGatewayAdapter,
    private readonly paypalOrders: PaypalOrdersAdapter,
    private readonly paypalSubscriptions: PaypalSubscriptionsAdapter,
  ) {}

  async execute(chargeId: string) {
    const charge = await this.chargesRepository.findById(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }
    if (!charge.externalChargeId) {
      throw new ConflictException('Esta cobrança não possui identificador externo para consultar.');
    }

    // Antes disso, qualquer cobrança (inclusive Cielo/PayPal) chamava sempre a
    // Asaas com o id externo de outro gateway — nunca dava pra saber o status real.
    let result: { status: ChargeStatus; raw: unknown };
    if (charge.gateway === 'ASAAS') {
      try {
        result = await this.gateway.consultCharge(charge.externalChargeId);
      } catch (error) {
        throw mapAsaasErrorToHttpException(error);
      }
    } else if (charge.gateway === 'PAYPAL') {
      const isSubscription = (charge.metadata as { totalCycles?: number } | null)?.totalCycles !== undefined;
      try {
        result = isSubscription
          ? await this.paypalSubscriptions.getSubscription(charge.externalChargeId)
          : await this.paypalOrders.getOrder(charge.externalChargeId);
      } catch (error) {
        throw mapPaypalErrorToHttpException(error);
      }
    } else {
      // Cielo é síncrona (aprovada/negada na hora da cobrança) e não expõe hoje um
      // endpoint de consulta usado por este sistema — nada a atualizar aqui.
      throw new ConflictException(`Atualização manual de status não é suportada para o gateway ${charge.gateway}.`);
    }

    return this.chargesRepository.applyStatusFromGateway(
      chargeId,
      result.status,
      result.raw as Prisma.InputJsonValue,
    );
  }
}
