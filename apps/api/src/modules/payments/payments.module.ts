import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { NegotiationsModule } from '../negotiations/negotiations.module';
import { PaymentsController } from './presentation/payments.controller';
import { PaymentMethodsController } from './presentation/payment-methods.controller';
import { CreatePaymentsUseCase } from './application/create-payments.use-case';
import { ListPaymentsUseCase } from './application/list-payments.use-case';
import { UpdatePaymentUseCase } from './application/update-payment.use-case';
import { GeneratePaymentLinkUseCase } from './application/generate-payment-link.use-case';
import { ListPaymentMethodsUseCase } from './application/list-payment-methods.use-case';
import { CreatePaymentMethodUseCase } from './application/create-payment-method.use-case';
import { UpdatePaymentMethodUseCase } from './application/update-payment-method.use-case';
import { DeletePaymentMethodUseCase } from './application/delete-payment-method.use-case';
import { PaymentsRepository } from './infra/payments.repository';
import { PaymentMethodsRepository } from './infra/payment-methods.repository';

@Module({
  imports: [NotificationsModule, NegotiationsModule],
  controllers: [PaymentsController, PaymentMethodsController],
  providers: [
    CreatePaymentsUseCase,
    ListPaymentsUseCase,
    UpdatePaymentUseCase,
    GeneratePaymentLinkUseCase,
    ListPaymentMethodsUseCase,
    CreatePaymentMethodUseCase,
    UpdatePaymentMethodUseCase,
    DeletePaymentMethodUseCase,
    PaymentsRepository,
    PaymentMethodsRepository,
  ],
  exports: [PaymentsRepository, PaymentMethodsRepository],
})
export class PaymentsModule {}
