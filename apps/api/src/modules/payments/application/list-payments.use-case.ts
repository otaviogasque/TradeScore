import { Injectable } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';
import { toPaymentResponse } from '../domain/payments.entity';

@Injectable()
export class ListPaymentsUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(debtorId?: string, negotiationId?: string, status?: string, createdById?: string) {
    const payments = await this.paymentsRepository.findAll(debtorId, negotiationId, status, createdById);
    return payments.map(toPaymentResponse);
  }
}
