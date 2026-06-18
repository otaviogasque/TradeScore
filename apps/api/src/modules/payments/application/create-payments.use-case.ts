import { Injectable } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';
import { CreatePaymentDto } from '../presentation/create-payment.dto';
import { PAYMENT_STATUS_TO_PRISMA, toPaymentResponse } from '../domain/payments.entity';

@Injectable()
export class CreatePaymentsUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(dto: CreatePaymentDto, createdById: string) {
    const payment = await this.paymentsRepository.create({
      negotiationId: dto.negotiationId,
      debtorId: dto.debtorId,
      installmentId: dto.installmentId,
      nome: dto.nome,
      link: dto.link,
      amount: dto.valor,
      paymentMethod: dto.paymentMethod,
      status: dto.status ? (PAYMENT_STATUS_TO_PRISMA[dto.status] as any) : undefined,
      createdById,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
    });
    return toPaymentResponse(payment);
  }
}
