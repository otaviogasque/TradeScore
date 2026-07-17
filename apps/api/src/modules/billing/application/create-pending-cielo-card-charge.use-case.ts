import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { CieloCheckoutAdapter } from '../infra/cielo-checkout.adapter';
import { mapCieloErrorToHttpException } from '../../../infra/cielo/cielo-errors';
import { CreatePendingCieloCardChargeDto } from '../presentation/create-pending-cielo-card-charge.dto';

// Mesmo modelo do cartão Asaas/PayPal: o operador escolhe método/valor
// antecipadamente e a cobrança já nasce com uma checkoutUrl — o cliente final é
// redirecionado pra página hospedada da própria Cielo pra digitar o cartão, que
// nunca passa pelo nosso backend (reduz o escopo de PCI-DSS pra SAQ A). Antes disso
// existia um formulário de cartão inline nesta tela que enviava PAN/CVV pro nosso
// backend — migrado por decisão explícita após auditoria de segurança.
@Injectable()
export class CreatePendingCieloCardChargeUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly chargesRepository: ChargesRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly cieloCheckout: CieloCheckoutAdapter,
  ) {}

  async execute(dto: CreatePendingCieloCardChargeDto) {
    const negotiation = await this.negotiationsRepository.findById(dto.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${dto.negotiationId} não encontrada`);
    }

    const installments = dto.installments ?? 1;

    const idempotencyKey = createHash('sha256')
      .update(`${dto.negotiationId}:CIELO_CREDIT_CARD_PENDING:${dto.amount}:${installments}`)
      .digest('hex');

    const existing = await this.chargesRepository.findActiveByIdempotencyKey(idempotencyKey);
    if (existing) return existing;

    // OrderNumber do Checkout Cielo tem limite de 20 caracteres — não dá pra usar o
    // idempotencyKey inteiro (sha256 hex = 64 chars) nem o UUID da negociação.
    const orderNumber = idempotencyKey.slice(0, 20);

    let result;
    try {
      result = await this.cieloCheckout.createOrder({
        orderNumber,
        amount: dto.amount,
        customer: { name: negotiation.customer.name, email: negotiation.customer.email },
        description: dto.description,
      });
    } catch (error) {
      throw mapCieloErrorToHttpException(error);
    }

    const metadata: Record<string, unknown> = { installments };
    if (dto.description) metadata.description = dto.description;

    const { charge } = await this.paymentsRepository.createWithCharge({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: dto.amount,
      gateway: 'CIELO',
      charge: {
        method: 'CREDIT_CARD',
        amount: dto.amount,
        dueDate: new Date(),
        gateway: 'CIELO',
        externalChargeId: orderNumber,
        checkoutUrl: result.checkoutUrl,
        idempotencyKey,
        metadata: metadata as Prisma.InputJsonValue,
      },
      chargeEvents: ['CHARGE_CREATED'],
    });

    return charge;
  }
}
