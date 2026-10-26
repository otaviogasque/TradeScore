import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { NegotiationsModule } from '../negotiations/negotiations.module';
import { ReceiptsModule } from '../receipts/receipts.module';
import { AuditModule } from '../audit/audit.module';
import { BankDetailsGuardService } from './application/bank-details-guard.service';
import { UpdatePaymentMethodBankDetailsUseCase } from './application/update-payment-method-bank-details.use-case';
import { PaymentsController } from './presentation/payments.controller';
import { PaymentMethodsController } from './presentation/payment-methods.controller';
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
  imports: [NotificationsModule, NegotiationsModule, ReceiptsModule, AuditModule],
  controllers: [PaymentsController, PaymentMethodsController],
  providers: [
    ListPaymentsUseCase,
    UpdatePaymentUseCase,
    GeneratePaymentLinkUseCase,
    ListPaymentMethodsUseCase,
    CreatePaymentMethodUseCase,
    UpdatePaymentMethodUseCase,
    DeletePaymentMethodUseCase,
    BankDetailsGuardService,
    UpdatePaymentMethodBankDetailsUseCase,
    PaymentsRepository,
    PaymentMethodsRepository,
  ],
  exports: [PaymentsRepository, PaymentMethodsRepository],
})
export class PaymentsModule {}
