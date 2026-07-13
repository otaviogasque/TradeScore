import { Module } from '@nestjs/common';
import { ChargesController } from './presentation/charges.controller';
import { PaymentsController } from './presentation/payments.controller';
import { CreateChargeUseCase } from './application/create-charge.use-case';
import { CancelChargeUseCase } from './application/cancel-charge.use-case';
import { GetChargeUseCase } from './application/get-charge.use-case';
import { RegisterPaymentAttemptUseCase } from './application/register-payment-attempt.use-case';
import { ListPaymentsUseCase } from './application/list-payments.use-case';
import { GetPaymentHistoryUseCase } from './application/get-payment-history.use-case';
import { CreatePixChargeUseCase } from './application/create-pix-charge.use-case';
import { CreateBoletoChargeUseCase } from './application/create-boleto-charge.use-case';
import { CreateCardChargeUseCase } from './application/create-card-charge.use-case';
import { RefreshChargeStatusUseCase } from './application/refresh-charge-status.use-case';
import { PaymentsRepository } from './infra/payments.repository';
import { ChargesRepository } from './infra/charges.repository';
import { AsaasAdapter } from './infra/asaas.adapter';
import { PAYMENT_GATEWAY_ADAPTER } from './domain/payment-gateway.adapter';
import { NegotiationsModule } from '../negotiations/negotiations.module';
import { CustomersModule } from '../customers/customers.module';

@Module({
  imports: [NegotiationsModule, CustomersModule],
  controllers: [ChargesController, PaymentsController],
  providers: [
    CreateChargeUseCase,
    CancelChargeUseCase,
    GetChargeUseCase,
    RegisterPaymentAttemptUseCase,
    ListPaymentsUseCase,
    GetPaymentHistoryUseCase,
    CreatePixChargeUseCase,
    CreateBoletoChargeUseCase,
    CreateCardChargeUseCase,
    RefreshChargeStatusUseCase,
    PaymentsRepository,
    ChargesRepository,
    AsaasAdapter,
    { provide: PAYMENT_GATEWAY_ADAPTER, useClass: AsaasAdapter },
  ],
})
export class BillingModule {}
