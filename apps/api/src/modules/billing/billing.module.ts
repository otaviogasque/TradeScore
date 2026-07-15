import { Module } from '@nestjs/common';
import { ChargesController } from './presentation/charges.controller';
import { PaymentsController } from './presentation/payments.controller';
import { NegotiationChargePlansController } from './presentation/negotiation-charge-plans.controller';
import { CheckoutLinkController } from './presentation/checkout-link.controller';
import { PublicCheckoutController } from './presentation/public-checkout.controller';
import { CieloChargesController } from './presentation/cielo-charges.controller';
import { GenerateCheckoutLinkUseCase } from './application/generate-checkout-link.use-case';
import { GetPublicCheckoutUseCase } from './application/get-public-checkout.use-case';
import { SubmitPublicCieloCardPaymentUseCase } from './application/submit-public-cielo-card-payment.use-case';
import { CreateCieloCardChargeUseCase } from './application/create-cielo-card-charge.use-case';
import { CreatePendingCieloCardChargeUseCase } from './application/create-pending-cielo-card-charge.use-case';
import { CieloAdapter } from './infra/cielo.adapter';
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
import { GenerateNegotiationChargesUseCase } from './application/generate-negotiation-charges.use-case';
import { ListNegotiationChargePlansUseCase } from './application/list-negotiation-charge-plans.use-case';
import { PaymentsRepository } from './infra/payments.repository';
import { ChargesRepository } from './infra/charges.repository';
import { NegotiationChargePlansRepository } from './infra/negotiation-charge-plans.repository';
import { AsaasAdapter } from './infra/asaas.adapter';
import { PAYMENT_GATEWAY_ADAPTER } from './domain/payment-gateway.adapter';
import { NegotiationsModule } from '../negotiations/negotiations.module';
import { CustomersModule } from '../customers/customers.module';

@Module({
  imports: [NegotiationsModule, CustomersModule],
  controllers: [
    ChargesController,
    PaymentsController,
    NegotiationChargePlansController,
    CheckoutLinkController,
    PublicCheckoutController,
    CieloChargesController,
  ],
  providers: [
    GenerateCheckoutLinkUseCase,
    GetPublicCheckoutUseCase,
    SubmitPublicCieloCardPaymentUseCase,
    CreateCieloCardChargeUseCase,
    CreatePendingCieloCardChargeUseCase,
    CieloAdapter,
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
    GenerateNegotiationChargesUseCase,
    ListNegotiationChargePlansUseCase,
    PaymentsRepository,
    ChargesRepository,
    NegotiationChargePlansRepository,
    AsaasAdapter,
    { provide: PAYMENT_GATEWAY_ADAPTER, useClass: AsaasAdapter },
  ],
})
export class BillingModule {}
