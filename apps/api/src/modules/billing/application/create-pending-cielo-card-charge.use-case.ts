import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { CreatePendingCieloCardChargeDto } from '../presentation/create-pending-cielo-card-charge.dto';

// Cria a cobrança de cartão via Cielo do mesmo jeito que o cartão Asaas hoje: o
// operador escolhe o método/valor antecipadamente, SEM dado de cartão (a Cielo só
// recebe isso depois, quando o cliente final preenche pelo link público — ver
// SubmitPublicCieloCardPaymentUseCase). Fica PENDING até lá, sem externalChargeId.
@Injectable()
export class CreatePendingCieloCardChargeUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly chargesRepository: ChargesRepository,
    private readonly paymentsRepository: PaymentsRepository,
  ) {}

  // repeatIndex: ver CreatePixChargeUseCase.execute.
  async execute(dto: CreatePendingCieloCardChargeDto, options: { repeatIndex?: number } = {}) {
    const negotiation = await this.negotiationsRepository.findById(dto.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${dto.negotiationId} não encontrada`);
    }
    assertDiscountApproved(negotiation);
    assertCustomerNotBlacklisted(negotiation.customer, 'emitir cobrança');

    const installments = dto.installments ?? 1;

    const idempotencyKey = createHash('sha256')
      .update(`${dto.negotiationId}:CIELO_CREDIT_CARD_PENDING:${dto.amount}:${installments}${options.repeatIndex ? `:${options.repeatIndex}` : ''}`)
      .digest('hex');

    const existing = await this.chargesRepository.findActiveByIdempotencyKey(idempotencyKey);
    if (existing) return existing;

    // Parcelas escolhidas pelo operador agora, guardadas em metadata (Charge não tem
    // coluna própria pra isso) — recuperadas em SubmitPublicCieloCardPaymentUseCase na
    // hora de mandar a transação de verdade pra Cielo.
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
        idempotencyKey,
        metadata: metadata as Prisma.InputJsonValue,
      },
      chargeEvents: ['CHARGE_CREATED'],
    });

    return charge;
  }
}
