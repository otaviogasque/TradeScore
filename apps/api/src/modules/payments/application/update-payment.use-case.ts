import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';
import { UpdatePaymentDto } from '../presentation/update-payment.dto';
import { PAYMENT_STATUS_TO_PRISMA, toPaymentResponse } from '../domain/payments.entity';

@Injectable()
export class UpdatePaymentUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(id: string, dto: UpdatePaymentDto) {
    const existing = await this.paymentsRepository.findById(id);
    if (!existing) throw new NotFoundException('Pagamento não encontrado');

    const data: any = {};
    if (dto.nome !== undefined) data.nome = dto.nome;
    if (dto.link !== undefined) data.link = dto.link;
    if (dto.valor !== undefined) data.amount = dto.valor;
    if (dto.paymentMethod !== undefined) data.paymentMethod = dto.paymentMethod;
    if (dto.status) data.status = PAYMENT_STATUS_TO_PRISMA[dto.status] ?? dto.status;
    if (dto.expiresAt) data.expiresAt = new Date(dto.expiresAt);
    if (dto.paidAt) data.paidAt = new Date(dto.paidAt);

    const payment = await this.paymentsRepository.update(id, data);
    return toPaymentResponse(payment);
  }
}
