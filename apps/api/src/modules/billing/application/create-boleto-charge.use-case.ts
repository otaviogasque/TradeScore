import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { PaymentEventType, Prisma } from '@prisma/client';
import { PaymentsRepository } from '../infra/payments.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import {
  PAYMENT_GATEWAY_ADAPTER,
  PaymentGatewayAdapter,
} from '../domain/payment-gateway.adapter';
import { CreateGatewayChargeDto } from '../presentation/create-gateway-charge.dto';
import { mapAsaasErrorToHttpException } from '../../../infra/asaas/asaas-errors';

@Injectable()
export class CreateBoletoChargeUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly chargesRepository: ChargesRepository,
    private readonly paymentsRepository: PaymentsRepository,
    @Inject(PAYMENT_GATEWAY_ADAPTER)
    private readonly gateway: PaymentGatewayAdapter,
  ) {}

  // repeatIndex: posição desta cobrança entre itens IDÊNTICOS (mesma forma, valor e
  // data) da mesma negociação — ex.: dois PIX de R$ 500 no mesmo dia. 0 (o padrão)
  // mantém a chave de sempre; sem isso o segundo item era tratado como clique
  // duplo e reaproveitava a cobrança do primeiro. Ver GenerateNegotiationChargesUseCase.
  // extraMetadata/idempotencySuffix: usados pelo adiantamento de parcelas
  // (NegotiationAdvanceService), que precisa marcar a cobrança e não pode colidir
  // com uma cobrança comum de mesmo valor e data.
  async execute(
    dto: CreateGatewayChargeDto,
    options: { repeatIndex?: number; idempotencySuffix?: string; extraMetadata?: Record<string, unknown> } = {},
  ) {
    const negotiation = await this.negotiationsRepository.findById(dto.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${dto.negotiationId} não encontrada`);
    }
    assertDiscountApproved(negotiation);
    assertCustomerNotBlacklisted(negotiation.customer, 'emitir cobrança');

    const idempotencyKey = createHash('sha256')
      .update(`${dto.negotiationId}:BOLETO:${dto.amount}:${dto.dueDate}${options.repeatIndex ? `:${options.repeatIndex}` : ''}${options.idempotencySuffix ? `:${options.idempotencySuffix}` : ''}`)
      .digest('hex');

    const existing = await this.chargesRepository.findActiveByIdempotencyKey(idempotencyKey);
    if (existing) return existing;

    let result;
    try {
      result = await this.gateway.createBoletoCharge({
        customer: {
          id: negotiation.customer.id,
          name: negotiation.customer.name,
          cpfCnpj: negotiation.customer.cpfCnpj,
          email: negotiation.customer.email,
          phone: negotiation.customer.phone,
        },
        amount: dto.amount,
        dueDate: dto.dueDate,
        externalReference: idempotencyKey,
        description: dto.description,
      });
    } catch (error) {
      throw mapAsaasErrorToHttpException(error);
    }

    const events: PaymentEventType[] = ['CHARGE_CREATED'];
    if (result.boletoUrl) events.push('BOLETO_GENERATED');

    const metadata: Record<string, unknown> = { ...result.metadata };
    if (dto.description) metadata.description = dto.description;
    Object.assign(metadata, options.extraMetadata);

    const { charge } = await this.paymentsRepository.createWithCharge({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: dto.amount,
      gateway: 'ASAAS',
      charge: {
        method: 'BOLETO',
        amount: dto.amount,
        dueDate: new Date(dto.dueDate),
        gateway: 'ASAAS',
        externalChargeId: result.externalChargeId,
        boletoUrl: result.boletoUrl,
        idempotencyKey,
        metadata: Object.keys(metadata).length > 0 ? (metadata as Prisma.InputJsonValue) : undefined,
      },
      chargeEvents: events,
    });

    return charge;
  }
}
