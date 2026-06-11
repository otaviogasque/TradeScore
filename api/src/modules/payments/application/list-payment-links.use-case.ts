import { Injectable } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';

@Injectable()
export class ListPaymentLinksUseCase {
    constructor(private readonly paymentsRepository: PaymentsRepository) { }

    async execute(filters?: { debtorId?: string; negotiationId?: string; status?: string }) {
        return this.paymentsRepository.findAll(filters);
    }
}