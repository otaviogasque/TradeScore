import { Injectable } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';
import { CreatePaymentLinkDto } from '../presentation/payments.dto';

@Injectable()
export class CreatePaymentLinkUseCase {
    constructor(private readonly paymentsRepository: PaymentsRepository) { }

    async execute(dto: CreatePaymentLinkDto) {
        return this.paymentsRepository.create({
            ...dto,
            status: 'pendente',
        });
    }
}