import { Module } from '@nestjs/common';
import { PaymentsController } from './presentation/payments.controller';
import { CreatePaymentLinkUseCase } from './application/create-payment-link.use-case';
import { ListPaymentLinksUseCase } from './application/list-payment-links.use-case';
import { UpdatePaymentLinkUseCase } from './application/update-payment-link.use-case';
import { PaymentsRepository } from './infra/payments.repository';

@Module({
    controllers: [PaymentsController],
    providers: [
        CreatePaymentLinkUseCase,
        ListPaymentLinksUseCase,
        UpdatePaymentLinkUseCase,
        PaymentsRepository,
    ],
    exports: [PaymentsRepository],
})
export class PaymentsModule { }