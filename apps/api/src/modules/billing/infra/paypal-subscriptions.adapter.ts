import { Injectable } from '@nestjs/common';
import { ChargeStatus } from '@prisma/client';
import { PaypalHttpClient } from '../../../infra/paypal/paypal-http.client';
import { mapPaypalSubscriptionStatusToChargeStatus } from '../domain/paypal-status-mapping';
import { PaypalCurrency } from './paypal-orders.adapter';

// Fluxo recorrente/parcelado do PayPal (Billing Plans + Subscriptions) — diferente
// de Orders (uma cobrança única): o cliente aprova UMA VEZ, e o PayPal cobra
// automaticamente todo mês, por N ciclos, sem nenhuma ação nossa. Cada assinatura
// tem seu próprio Product + Plan descartáveis (não reaproveitados entre negociações
// — mantém a criação simples, sem precisar rastrear um catálogo compartilhado).
export interface PaypalSubscriptionChargeInput {
  installmentAmount: number;
  currency?: PaypalCurrency;
  totalCycles: number;
  externalReference: string;
  description?: string;
  returnUrl: string;
  cancelUrl: string;
}

export interface PaypalSubscriptionResult {
  subscriptionId: string;
  checkoutUrl: string;
  raw: unknown;
}

export interface PaypalSubscriptionStatus {
  status: ChargeStatus;
  raw: unknown;
}

interface PaypalIdResponse {
  id: string;
}

interface PaypalSubscriptionResponse {
  id: string;
  status: string;
  links?: Array<{ rel: string; href: string }>;
}

const NAME_MAX_LENGTH = 127;

@Injectable()
export class PaypalSubscriptionsAdapter {
  constructor(private readonly http: PaypalHttpClient) {}

  private async createProduct(name: string, referenceId: string): Promise<string> {
    const response = await this.http.request<PaypalIdResponse>(
      'POST',
      '/v1/catalogs/products',
      { name: name.slice(0, NAME_MAX_LENGTH), type: 'SERVICE', category: 'SOFTWARE' },
      { 'PayPal-Request-Id': `product-${referenceId}` },
    );
    return response.id;
  }

  private async createPlan(productId: string, input: PaypalSubscriptionChargeInput): Promise<string> {
    const response = await this.http.request<PaypalIdResponse>(
      'POST',
      '/v1/billing/plans',
      {
        product_id: productId,
        name: `Plano ${input.externalReference}`.slice(0, NAME_MAX_LENGTH),
        billing_cycles: [
          {
            frequency: { interval_unit: 'MONTH', interval_count: 1 },
            tenure_type: 'REGULAR',
            sequence: 1,
            total_cycles: input.totalCycles,
            pricing_scheme: {
              fixed_price: { value: input.installmentAmount.toFixed(2), currency_code: input.currency ?? 'BRL' },
            },
          },
        ],
        payment_preferences: {
          auto_bill_outstanding: true,
          payment_failure_threshold: 1,
        },
      },
      { 'PayPal-Request-Id': `plan-${input.externalReference}` },
    );
    return response.id;
  }

  async createSubscription(input: PaypalSubscriptionChargeInput): Promise<PaypalSubscriptionResult> {
    const productId = await this.createProduct(
      input.description ?? 'Negociação TradeScore',
      input.externalReference,
    );
    const planId = await this.createPlan(productId, input);

    const response = await this.http.request<PaypalSubscriptionResponse>(
      'POST',
      '/v1/billing/subscriptions',
      {
        plan_id: planId,
        custom_id: input.externalReference,
        application_context: {
          return_url: input.returnUrl,
          cancel_url: input.cancelUrl,
          user_action: 'SUBSCRIBE_NOW',
        },
      },
      { 'PayPal-Request-Id': `sub-${input.externalReference}` },
    );

    const approveLink = response.links?.find((link) => link.rel === 'approve')?.href;
    if (!approveLink) {
      throw new Error('PayPal não retornou o link de aprovação da assinatura.');
    }

    return { subscriptionId: response.id, checkoutUrl: approveLink, raw: response };
  }

  // Usado como reforço manual ("Atualizar status") já que ainda não há garantia de
  // que todo evento de webhook chegue — consulta o estado atual direto no PayPal.
  async getSubscription(subscriptionId: string): Promise<PaypalSubscriptionStatus> {
    const response = await this.http.request<PaypalSubscriptionResponse>(
      'GET',
      `/v1/billing/subscriptions/${subscriptionId}`,
    );
    return { status: mapPaypalSubscriptionStatusToChargeStatus(response.status), raw: response };
  }

  // Diferente de uma Order (que nunca chega a cobrar nada até ser capturada — sem
  // captura, ela só expira sozinha), uma assinatura ATIVA continua cobrando o
  // cliente todo mês até ser cancelada de verdade no PayPal. Cancelar só localmente
  // (sem essa chamada) deixaria o PayPal cobrando por fora, sem o TradeScore saber.
  async cancelSubscription(subscriptionId: string, reason?: string): Promise<void> {
    await this.http.request('POST', `/v1/billing/subscriptions/${subscriptionId}/cancel`, {
      reason: reason ?? 'Cancelado pelo operador',
    });
  }
}
