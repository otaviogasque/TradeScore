import { Module } from '@nestjs/common';
import { ChargesController } from './presentation/charges.controller';
import { PaymentsController } from './presentation/payments.controller';
import { NegotiationChargePlansController } from './presentation/negotiation-charge-plans.controller';
import { NegotiationAdvanceController } from './presentation/negotiation-advance.controller';
import { NegotiationAdvanceService } from './application/negotiation-advance.service';
import { CheckoutLinkController } from './presentation/checkout-link.controller';
import { PublicCheckoutController } from './presentation/public-checkout.controller';
import { CieloChargesController } from './presentation/cielo-charges.controller';
import { PaypalWebhookController } from './presentation/paypal-webhook.controller';
import { AsaasWebhookController } from './presentation/asaas-webhook.controller';
import { GenerateCheckoutLinkUseCase } from './application/generate-checkout-link.use-case';
import { GetPublicCheckoutUseCase } from './application/get-public-checkout.use-case';
import { SubmitPublicCieloCardPaymentUseCase } from './application/submit-public-cielo-card-payment.use-case';
import { CreateCieloCardChargeUseCase } from './application/create-cielo-card-charge.use-case';
import { CreatePendingCieloCardChargeUseCase } from './application/create-pending-cielo-card-charge.use-case';
import { CieloAdapter } from './infra/cielo.adapter';
import { CreatePaypalOrderChargeUseCase } from './application/create-paypal-order-charge.use-case';
import { CapturePaypalOrderChargeUseCase } from './application/capture-paypal-order-charge.use-case';
import { CreatePaypalSubscriptionChargeUseCase } from './application/create-paypal-subscription-charge.use-case';
import { PaypalOrdersAdapter } from './infra/paypal-orders.adapter';
import { PaypalSubscriptionsAdapter } from './infra/paypal-subscriptions.adapter';
import { PaypalWebhooksAdapter } from './infra/paypal-webhooks.adapter';
import { HandlePaypalWebhookUseCase } from './application/handle-paypal-webhook.use-case';
import { HandleAsaasWebhookUseCase } from './application/handle-asaas-webhook.use-case';
import { CreateChargeUseCase } from './application/create-charge.use-case';
import { CancelChargeUseCase } from './application/cancel-charge.use-case';
import { GetChargeUseCase } from './application/get-charge.use-case';
import { RegisterPaymentAttemptUseCase } from './application/register-payment-attempt.use-case';
import { ListPaymentsUseCase } from './application/list-payments.use-case';
import { GetPaymentHistoryUseCase } from './application/get-payment-history.use-case';
import { GetCustomerPaymentsOverviewUseCase } from './application/get-customer-payments-overview.use-case';
import { CreatePixChargeUseCase } from './application/create-pix-charge.use-case';
import { CreateBoletoChargeUseCase } from './application/create-boleto-charge.use-case';
import { CreateCardChargeUseCase } from './application/create-card-charge.use-case';
import { RefreshChargeStatusUseCase } from './application/refresh-charge-status.use-case';
import { GenerateNegotiationChargesUseCase } from './application/generate-negotiation-charges.use-case';
import { FxRatesAdapter } from './infra/fx-rates.adapter';
import { ReleaseDeferredBoletosService } from './application/release-deferred-boletos.service';
import { CancelOpenChargesOnSettlementService } from './application/cancel-open-charges-on-settlement.service';
import { ListNegotiationChargePlansUseCase } from './application/list-negotiation-charge-plans.use-case';
import { PaymentsRepository } from './infra/payments.repository';
import { ChargesRepository } from './infra/charges.repository';
import { NegotiationChargePlansRepository } from './infra/negotiation-charge-plans.repository';
import { AsaasAdapter } from './infra/asaas.adapter';
import { PAYMENT_GATEWAY_ADAPTER } from './domain/payment-gateway.adapter';
import { NegotiationsModule } from '../negotiations/negotiations.module';
import { CustomersModule } from '../customers/customers.module';
import { ReceiptsModule } from '../receipts/receipts.module';
import { PaymentsModule } from '../payments/payments.module';
import { ConfirmManualChargeUseCase } from './application/confirm-manual-charge.use-case';
import { CreateCieloRecurringChargeUseCase } from './application/create-cielo-recurring-charge.use-case';
import { ProcessCieloRecurringChargesUseCase } from './application/process-cielo-recurring-charges.use-case';
import { CieloRecurringChargeScheduler } from './infra/cielo-recurring-charge.scheduler';

@Module({
  imports: [NegotiationsModule, CustomersModule, ReceiptsModule, PaymentsModule],
  controllers: [
    ChargesController,
    PaymentsController,
    NegotiationChargePlansController,
    NegotiationAdvanceController,
    CheckoutLinkController,
    PublicCheckoutController,
    CieloChargesController,
    PaypalWebhookController,
    AsaasWebhookController,
  ],
  providers: [
    GenerateCheckoutLinkUseCase,
    GetPublicCheckoutUseCase,
    SubmitPublicCieloCardPaymentUseCase,
    CreateCieloCardChargeUseCase,
    CreatePendingCieloCardChargeUseCase,
    CieloAdapter,
    CreatePaypalOrderChargeUseCase,
    CapturePaypalOrderChargeUseCase,
    CreatePaypalSubscriptionChargeUseCase,
    PaypalOrdersAdapter,
    PaypalSubscriptionsAdapter,
    PaypalWebhooksAdapter,
    HandlePaypalWebhookUseCase,
    HandleAsaasWebhookUseCase,
    CreateChargeUseCase,
    CancelChargeUseCase,
    GetChargeUseCase,
    RegisterPaymentAttemptUseCase,
    ListPaymentsUseCase,
    GetPaymentHistoryUseCase,
    GetCustomerPaymentsOverviewUseCase,
    CreatePixChargeUseCase,
    CreateBoletoChargeUseCase,
    CreateCardChargeUseCase,
    RefreshChargeStatusUseCase,
    GenerateNegotiationChargesUseCase,
    ReleaseDeferredBoletosService,
    CancelOpenChargesOnSettlementService,
    NegotiationAdvanceService,
    FxRatesAdapter,
    ListNegotiationChargePlansUseCase,
    ConfirmManualChargeUseCase,
    CreateCieloRecurringChargeUseCase,
    ProcessCieloRecurringChargesUseCase,
    CieloRecurringChargeScheduler,
    PaymentsRepository,
    ChargesRepository,
    NegotiationChargePlansRepository,
    AsaasAdapter,
    { provide: PAYMENT_GATEWAY_ADAPTER, useClass: AsaasAdapter },
  ],
})
export class BillingModule {}
