import { Module } from '@nestjs/common';
import { ChargesController } from './presentation/charges.controller';
import { PaymentsController } from './presentation/payments.controller';
import { CreateChargeUseCase } from './application/create-charge.use-case';
import { CancelChargeUseCase } from './application/cancel-charge.use-case';
import { GetChargeUseCase } from './application/get-charge.use-case';
import { RegisterPaymentAttemptUseCase } from './application/register-payment-attempt.use-case';
import { ListPaymentsUseCase } from './application/list-payments.use-case';
import { GetPaymentHistoryUseCase } from './application/get-payment-history.use-case';
import { PaymentsRepository } from './infra/payments.repository';
import { ChargesRepository } from './infra/charges.repository';
import { NegotiationsModule } from '../negotiations/negotiations.module';

@Module({
  imports: [NegotiationsModule],
  controllers: [ChargesController, PaymentsController],
  providers: [
    CreateChargeUseCase,
    CancelChargeUseCase,
    GetChargeUseCase,
    RegisterPaymentAttemptUseCase,
    ListPaymentsUseCase,
    GetPaymentHistoryUseCase,
    PaymentsRepository,
    ChargesRepository,
  ],
})
export class BillingModule {}
