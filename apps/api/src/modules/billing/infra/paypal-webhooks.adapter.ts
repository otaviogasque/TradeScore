import { Injectable } from '@nestjs/common';
import { PaypalHttpClient } from '../../../infra/paypal/paypal-http.client';

// Verifica que um webhook realmente veio do PayPal (não de um atacante forjando o
// payload) — via chamada à própria API do PayPal, sem precisar validar certificado
// localmente. Necessário porque, diferente das outras rotas /api/public/*, este
// endpoint precisa aceitar POSTs de fora sem token assinado nosso — a autenticidade
// vem inteiramente dessa verificação.
export interface PaypalWebhookHeaders {
  transmissionId: string;
  transmissionTime: string;
  certUrl: string;
  authAlgo: string;
  transmissionSig: string;
}

@Injectable()
export class PaypalWebhooksAdapter {
  constructor(private readonly http: PaypalHttpClient) {}

  async verifySignature(headers: PaypalWebhookHeaders, event: unknown): Promise<boolean> {
    const webhookId = process.env.PAYPAL_WEBHOOK_ID_SANDBOX;
    if (!webhookId) {
      throw new Error('PayPal não configurado — defina PAYPAL_WEBHOOK_ID_SANDBOX.');
    }

    const response = await this.http.request<{ verification_status: string }>(
      'POST',
      '/v1/notifications/verify-webhook-signature',
      {
        transmission_id: headers.transmissionId,
        transmission_time: headers.transmissionTime,
        cert_url: headers.certUrl,
        auth_algo: headers.authAlgo,
        transmission_sig: headers.transmissionSig,
        webhook_id: webhookId,
        webhook_event: event,
      },
    );

    return response.verification_status === 'SUCCESS';
  }
}
