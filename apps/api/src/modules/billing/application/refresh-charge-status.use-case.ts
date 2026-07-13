import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import {
  PAYMENT_GATEWAY_ADAPTER,
  PaymentGatewayAdapter,
} from '../domain/payment-gateway.adapter';
import { mapAsaasErrorToHttpException } from '../../../infra/asaas/asaas-errors';

@Injectable()
export class RefreshChargeStatusUseCase {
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
    if (!charge.externalChargeId) {
      throw new ConflictException('Esta cobrança não possui identificador externo para consultar.');
    }

    let result;
    try {
      result = await this.gateway.consultCharge(charge.externalChargeId);
    } catch (error) {
      throw mapAsaasErrorToHttpException(error);
    }

    return this.chargesRepository.applyStatusFromGateway(
      chargeId,
      result.status,
      result.raw as Prisma.InputJsonValue,
    );
  }
}
