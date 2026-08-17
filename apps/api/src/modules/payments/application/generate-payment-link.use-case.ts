import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { toPaymentResponse } from '../domain/payments.entity';
import { calculateDefaultExpiration } from '../domain/payment-rules';
import { GeneratePaymentLinkDto } from '../presentation/generate-payment-link.dto';

@Injectable()
export class GeneratePaymentLinkUseCase {
  constructor(
    private readonly paymentsRepository: PaymentsRepository,
    private readonly negotiationsRepository: NegotiationsRepository,
  ) {}

  async execute(dto: GeneratePaymentLinkDto, createdById: string) {
    const negotiation = await this.negotiationsRepository.findById(dto.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${dto.negotiationId} não encontrada`);
    }
    assertDiscountApproved(negotiation);
    assertCustomerNotBlacklisted((negotiation as any).customer, 'gerar link de pagamento');

    const expiresAt = dto.expiresAt
      ? new Date(dto.expiresAt)
      : calculateDefaultExpiration(dto.expirationDays ?? 7);

    const url = dto.url ?? this.buildInternalLink(dto.negotiationId, dto.paymentPlanInstallmentId);

    const payment = await this.paymentsRepository.create({
      negotiationId: dto.negotiationId,
      paymentPlanInstallmentId: dto.paymentPlanInstallmentId,
      nome: dto.nome,
      url,
      amount: dto.valor,
      paymentMethod: dto.paymentMethod,
      status: 'PENDING',
      createdById,
      expiresAt,
    });

    return toPaymentResponse(payment);
  }

  private buildInternalLink(negotiationId: string, paymentPlanInstallmentId?: string): string {
    const base = `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/pay/${negotiationId}`;
    return paymentPlanInstallmentId ? `${base}?installment=${paymentPlanInstallmentId}` : base;
  }
}
