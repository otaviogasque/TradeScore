import { Injectable } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';
import { UpdatePaymentLinkDto } from '../presentation/payments.dto';

@Injectable()
export class UpdatePaymentLinkUseCase {
    constructor(private readonly paymentsRepository: PaymentsRepository) { }

    async execute(id: string, dto: UpdatePaymentLinkDto) {
        return this.paymentsRepository.update(id, dto);
    }
}