import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ChargesRepository } from '../infra/charges.repository';
import { canCancelCharge } from '../domain/charge-rules';
import {
  PAYMENT_GATEWAY_ADAPTER,
  PaymentGatewayAdapter,
} from '../domain/payment-gateway.adapter';
import { mapAsaasErrorToHttpException } from '../../../infra/asaas/asaas-errors';
import { CieloAdapter } from '../infra/cielo.adapter';
import { mapCieloErrorToHttpException } from '../../../infra/cielo/cielo-errors';
import { PaypalSubscriptionsAdapter } from '../infra/paypal-subscriptions.adapter';
import { mapPaypalErrorToHttpException } from '../../../infra/paypal/paypal-errors';

@Injectable()
export class CancelChargeUseCase {
  constructor(
    private readonly chargesRepository: ChargesRepository,
    @Inject(PAYMENT_GATEWAY_ADAPTER)
    private readonly gateway: PaymentGatewayAdapter,
    // Injeção direta da classe concreta (não é um PaymentGatewayAdapter, ver
    // infra/cielo.adapter.ts) — usada só para o caminho de cancelamento de
    // cobranças criadas via o endpoint paralelo da Cielo.
    private readonly cielo: CieloAdapter,
    private readonly paypalSubscriptions: PaypalSubscriptionsAdapter,
  ) {}

  async execute(chargeId: string) {
    const charge = await this.chargesRepository.findById(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }
    if (!canCancelCharge(charge.status)) {
      throw new ConflictException('Esta cobrança não pode mais ser cancelada.');
    }

    if (charge.gateway === 'ASAAS' && charge.externalChargeId) {
      try {
        await this.gateway.cancelCharge(charge.externalChargeId);
      } catch (error) {
        throw mapAsaasErrorToHttpException(error);
      }
    } else if (charge.gateway === 'CIELO' && charge.externalChargeId) {
      try {
        await this.cielo.cancelCharge(charge.externalChargeId);
      } catch (error) {
        throw mapCieloErrorToHttpException(error);
      }
    } else if (charge.gateway === 'PAYPAL' && charge.externalChargeId) {
      // Só assinaturas (Subscriptions) têm o que cancelar de verdade no PayPal — uma
      // Order (à vista) ainda não capturada nunca chega a cobrar nada, então cancelar
      // só localmente já é suficiente (ela simplesmente expira sozinha lá).
      const isSubscription = (charge.metadata as { totalCycles?: number } | null)?.totalCycles !== undefined;
      if (isSubscription) {
        try {
          await this.paypalSubscriptions.cancelSubscription(charge.externalChargeId);
        } catch (error) {
          throw mapPaypalErrorToHttpException(error);
        }
      }
    }

    // Cielo recorrente não tem um objeto de assinatura pra cancelar via API (ao
    // contrário do PayPal) — a única forma de "parar" os ciclos futuros é cancelar
    // localmente as demais Charges PENDING do mesmo plano, senão o scheduler
    // (ProcessCieloRecurringChargesUseCase) continuaria recobrando o cliente todo mês.
    const isCieloRecurring =
      charge.gateway === 'CIELO' &&
      (charge.metadata as { totalCycles?: number } | null)?.totalCycles !== undefined;
    if (isCieloRecurring && charge.negotiationChargePlanId) {
      await this.chargesRepository.cancelPendingByPlanId(charge.negotiationChargePlanId, chargeId);
    }

    return this.chargesRepository.cancel(chargeId);
  }
}
