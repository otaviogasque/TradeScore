import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ChargesRepository } from '../infra/charges.repository';
import { canCancelCharge } from '../domain/charge-rules';
import {
  PAYMENT_GATEWAY_ADAPTER,
  PaymentGatewayAdapter,
} from '../domain/payment-gateway.adapter';
import { mapAsaasErrorToHttpException } from '../../../infra/asaas/asaas-errors';

@Injectable()
export class CancelChargeUseCase {
  constructor(
    private readonly chargesRepository: ChargesRepository,
    @Inject(PAYMENT_GATEWAY_ADAPTER)
    private readonly gateway: PaymentGatewayAdapter,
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
    }

    return this.chargesRepository.cancel(chargeId);
  }
}
