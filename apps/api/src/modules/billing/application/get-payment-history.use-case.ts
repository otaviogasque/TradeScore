import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';

@Injectable()
export class GetPaymentHistoryUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(paymentId: string) {
    const payment = await this.paymentsRepository.findWithHistory(paymentId);
    if (!payment) {
      throw new NotFoundException(`Pagamento com ID ${paymentId} não encontrado`);
    }
    return payment;
  }
}
