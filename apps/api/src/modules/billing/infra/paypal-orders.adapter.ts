import { Injectable } from '@nestjs/common';
import { ChargeStatus, Prisma } from '@prisma/client';
import { PaypalHttpClient } from '../../../infra/paypal/paypal-http.client';
import { mapPaypalOrderStatusToChargeStatus } from '../domain/paypal-status-mapping';

// Fluxo à vista do PayPal (Orders API v2) — modelo de "invoice hospedada" igual ao
// cartão Asaas: cria a order e devolve o link de aprovação; o cliente aprova no
// site do PayPal e volta pro TradeScore, que então captura o pagamento. Adapter
// dedicado (fora de PaymentGatewayAdapter) seguindo o mesmo padrão da Cielo — o
// token PAYMENT_GATEWAY_ADAPTER continua apontando só pra Asaas.
export type PaypalCurrency = 'BRL' | 'USD' | 'EUR' | 'GBP';

export interface PaypalOrderChargeInput {
  amount: number;
  currency?: PaypalCurrency;
  externalReference: string;
  description?: string;
  returnUrl: string;
  cancelUrl: string;
}

export interface PaypalOrderChargeResult {
  externalChargeId: string;
  checkoutUrl: string;
  raw: unknown;
}

export interface PaypalCaptureResult {
  status: ChargeStatus;
  raw: unknown;
}

interface PaypalOrderResponse {
  id: string;
  status: string;
  links?: Array<{ rel: string; href: string }>;
}

const SOFT_DESCRIPTION_MAX_LENGTH = 127;

@Injectable()
export class PaypalOrdersAdapter {
  constructor(private readonly http: PaypalHttpClient) {}

  async createOrder(input: PaypalOrderChargeInput): Promise<PaypalOrderChargeResult> {
    const response = await this.http.request<PaypalOrderResponse>(
      'POST',
      '/v2/checkout/orders',
      {
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: input.externalReference,
            custom_id: input.externalReference,
            description: input.description?.slice(0, SOFT_DESCRIPTION_MAX_LENGTH),
            amount: { currency_code: input.currency ?? 'BRL', value: input.amount.toFixed(2) },
          },
        ],
        application_context: {
          return_url: input.returnUrl,
          cancel_url: input.cancelUrl,
          user_action: 'PAY_NOW',
          shipping_preference: 'NO_SHIPPING',
        },
      },
      // Idempotência: reenviar a mesma requisição (retry de rede) não cria uma
      // segunda order.
      { 'PayPal-Request-Id': input.externalReference },
    );

    const approveLink = response.links?.find((link) => link.rel === 'approve')?.href;
    if (!approveLink) {
      throw new Error('PayPal não retornou o link de aprovação da order.');
    }

    return { externalChargeId: response.id, checkoutUrl: approveLink, raw: response };
  }

  async captureOrder(orderId: string): Promise<PaypalCaptureResult> {
    const response = await this.http.request<PaypalOrderResponse>(
      'POST',
      `/v2/checkout/orders/${orderId}/capture`,
      {},
    );

    return {
      status: mapPaypalOrderStatusToChargeStatus(response.status),
      raw: response as unknown as Prisma.InputJsonValue,
    };
  }

  // Usado por "Atualizar status" — só é útil pra ver se o cliente já aprovou
  // (status muda pra APPROVED) sem ter voltado ainda pro TradeScore pra capturar.
  // Depois de capturada, o status real já foi resolvido pelo retorno do cliente.
  async getOrder(orderId: string): Promise<PaypalCaptureResult> {
    const response = await this.http.request<PaypalOrderResponse>('GET', `/v2/checkout/orders/${orderId}`);

    return {
      status: mapPaypalOrderStatusToChargeStatus(response.status),
      raw: response as unknown as Prisma.InputJsonValue,
    };
  }
}
