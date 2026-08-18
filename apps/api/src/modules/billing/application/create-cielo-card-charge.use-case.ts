import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { CieloAdapter } from '../infra/cielo.adapter';
import { mapCieloErrorToHttpException } from '../../../infra/cielo/cielo-errors';
import { CreateCieloCardChargeDto } from '../presentation/create-cielo-card-charge.dto';

@Injectable()
export class CreateCieloCardChargeUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly chargesRepository: ChargesRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly cielo: CieloAdapter,
  ) {}

  async execute(dto: CreateCieloCardChargeDto) {
    const negotiation = await this.negotiationsRepository.findById(dto.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${dto.negotiationId} não encontrada`);
    }
    assertDiscountApproved(negotiation);
    assertCustomerNotBlacklisted(negotiation.customer, 'emitir cobrança');

    const idempotencyKey = createHash('sha256')
      .update(`${dto.negotiationId}:CIELO_CREDIT_CARD:${dto.amount}:${dto.installments ?? 1}`)
      .digest('hex');

    const existing = await this.chargesRepository.findActiveByIdempotencyKey(idempotencyKey);
    if (existing) return existing;

    let result;
    try {
      result = await this.cielo.createCardCharge({
        customer: { name: negotiation.customer.name, email: negotiation.customer.email },
        amount: dto.amount,
        externalReference: idempotencyKey,
        description: dto.description,
        installments: dto.installments,
        card: dto.card,
      });
    } catch (error) {
      throw mapCieloErrorToHttpException(error);
    }

    const { charge } = await this.paymentsRepository.createWithCharge({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: dto.amount,
      gateway: 'CIELO',
      charge: {
        method: 'CREDIT_CARD',
        amount: dto.amount,
        // Cielo cobra de forma síncrona/imediata — não há um "vencimento" real como em
        // boleto/Pix, então a data de criação é o melhor valor disponível.
        dueDate: new Date(),
        gateway: 'CIELO',
        externalChargeId: result.externalChargeId,
        idempotencyKey,
        metadata: dto.description ? { description: dto.description } : undefined,
      },
      chargeEvents: ['CHARGE_CREATED'],
    });

    // A Cielo já resolve a cobrança (aprovada/negada) na própria resposta de criação —
    // diferente da Asaas, que começa PENDING e só confirma depois via refresh/webhook.
    // Reaproveita a mesma cascata Payment/PaymentEvent que refresh/webhook já usam,
    // em vez de duplicar essa lógica aqui.
    return this.chargesRepository.applyStatusFromGateway(
      charge.id,
      result.status,
      result.raw as Prisma.InputJsonValue,
    );
  }
}
