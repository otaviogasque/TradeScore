import { Injectable } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';
import { toPaymentResponse } from '../domain/payments.entity';
import { calculateDefaultExpiration } from '../domain/payment-rules';
import { GeneratePaymentLinkDto } from '../presentation/generate-payment-link.dto';

@Injectable()
export class GeneratePaymentLinkUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(dto: GeneratePaymentLinkDto, createdById: string) {
    const expiresAt = dto.expiresAt
      ? new Date(dto.expiresAt)
      : calculateDefaultExpiration(dto.expirationDays ?? 7);

    const link = dto.link ?? this.buildInternalLink(dto.negotiationId, dto.installmentId);

    const payment = await this.paymentsRepository.create({
      negotiationId: dto.negotiationId,
      debtorId: dto.debtorId,
      installmentId: dto.installmentId,
      nome: dto.nome,
      link,
      amount: dto.valor,
      paymentMethod: dto.paymentMethod,
      status: 'PENDING',
      createdById,
      expiresAt,
    });

    return toPaymentResponse(payment);
  }

  private buildInternalLink(negotiationId: string, installmentId?: string): string {
    const base = `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/pay/${negotiationId}`;
    return installmentId ? `${base}?installment=${installmentId}` : base;
  }
}
