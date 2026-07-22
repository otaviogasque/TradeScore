import { PaypalWebhooksAdapter } from './paypal-webhooks.adapter';
import { PaypalHttpClient } from '../../../infra/paypal/paypal-http.client';

describe('PaypalWebhooksAdapter', () => {
  let http: { request: jest.Mock };
  let adapter: PaypalWebhooksAdapter;

  const headers = {
    transmissionId: 'trans-1',
    transmissionTime: '2026-07-16T00:00:00Z',
    certUrl: 'https://api.paypal.com/cert',
    authAlgo: 'SHA256withRSA',
    transmissionSig: 'sig-abc',
  };
  const event = { event_type: 'PAYMENT.SALE.COMPLETED', resource: {} };

  beforeEach(() => {
    process.env.PAYPAL_WEBHOOK_ID_SANDBOX = 'webhook-1';
    http = { request: jest.fn() };
    adapter = new PaypalWebhooksAdapter(http as unknown as PaypalHttpClient);
  });

  afterEach(() => {
    delete process.env.PAYPAL_WEBHOOK_ID_SANDBOX;
  });

  it('lança erro se PAYPAL_WEBHOOK_ID_SANDBOX não estiver configurado', async () => {
    delete process.env.PAYPAL_WEBHOOK_ID_SANDBOX;
    await expect(adapter.verifySignature(headers, event)).rejects.toThrow('PAYPAL_WEBHOOK_ID_SANDBOX');
  });

  it('retorna true quando o PayPal confirma a assinatura', async () => {
    http.request.mockResolvedValue({ verification_status: 'SUCCESS' });

    const result = await adapter.verifySignature(headers, event);

    expect(http.request).toHaveBeenCalledWith('POST', '/v1/notifications/verify-webhook-signature', {
      transmission_id: 'trans-1',
      transmission_time: '2026-07-16T00:00:00Z',
      cert_url: 'https://api.paypal.com/cert',
      auth_algo: 'SHA256withRSA',
      transmission_sig: 'sig-abc',
      webhook_id: 'webhook-1',
      webhook_event: event,
    });
    expect(result).toBe(true);
  });

  it('retorna false quando o PayPal rejeita a assinatura', async () => {
    http.request.mockResolvedValue({ verification_status: 'FAILURE' });

    const result = await adapter.verifySignature(headers, event);

    expect(result).toBe(false);
  });
});
