import { ServiceUnavailableException } from '@nestjs/common';
import { PaypalWebhooksAdapter, hasPlausiblePaypalHeaders } from './paypal-webhooks.adapter';
import { PaypalHttpClient } from '../../../infra/paypal/paypal-http.client';
import { PaypalPermanentError, PaypalTransientError } from '../../../infra/paypal/paypal-errors';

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
    expect(await adapter.verifySignature(headers, event)).toBe(false);
  });

  describe('VULN-004 — POST sem os headers de assinatura', () => {
    it('sem nenhum header: false, sem chamar o PayPal', async () => {
      expect(await adapter.verifySignature({}, event)).toBe(false);
      expect(http.request).not.toHaveBeenCalled();
    });

    it.each(['transmissionId', 'transmissionTime', 'certUrl', 'authAlgo', 'transmissionSig'] as const)(
      'faltando só %s: false, sem chamar o PayPal',
      async (campo) => {
        expect(await adapter.verifySignature({ ...headers, [campo]: undefined }, event)).toBe(false);
        expect(await adapter.verifySignature({ ...headers, [campo]: '   ' }, event)).toBe(false);
        expect(http.request).not.toHaveBeenCalled();
      },
    );

    // Recusar cedo não depende de config: sem headers é 401 mesmo sem PayPal configurado.
    it('sem headers e sem PAYPAL_WEBHOOK_ID_SANDBOX: ainda false (não 500/503)', async () => {
      delete process.env.PAYPAL_WEBHOOK_ID_SANDBOX;
      expect(await adapter.verifySignature({}, event)).toBe(false);
    });
  });

  describe('cert_url', () => {
    it.each([
      'https://api.paypal.com/v1/notifications/certs/CERT-1',
      'https://api.sandbox.paypal.com/v1/notifications/certs/CERT-1',
    ])('aceita %s', (certUrl) => {
      expect(hasPlausiblePaypalHeaders({ ...headers, certUrl })).toBe(true);
    });

    it.each([
      'http://api.paypal.com/cert', // sem TLS
      'https://paypal.com.attacker.com/cert', // prefixo enganoso
      'https://evilpaypal.com/cert', // sufixo sem o ponto
      'https://attacker.com/?x=.paypal.com',
      'nao-e-url',
    ])('recusa %s sem chamar o PayPal', async (certUrl) => {
      expect(await adapter.verifySignature({ ...headers, certUrl }, event)).toBe(false);
      expect(http.request).not.toHaveBeenCalled();
    });
  });

  describe('quando não dá para verificar', () => {
    it('config ausente: 503 genérico, sem expor o nome da variável', async () => {
      delete process.env.PAYPAL_WEBHOOK_ID_SANDBOX;
      const p = adapter.verifySignature(headers, event);
      await expect(p).rejects.toThrow(ServiceUnavailableException);
      await expect(adapter.verifySignature(headers, event)).rejects.not.toThrow(/PAYPAL_WEBHOOK_ID/);
    });

    it.each([400, 422])('PayPal responde %i na verificação: assinatura inválida (false)', async (status) => {
      http.request.mockRejectedValue(new PaypalPermanentError(status, { name: 'VALIDATION_ERROR' }));
      expect(await adapter.verifySignature(headers, event)).toBe(false);
    });

    // A nossa credencial recusada não pode descartar pagamento real como "falso".
    it.each([401, 403])('PayPal responde %i (credencial nossa): 503, para o PayPal reenviar', async (status) => {
      http.request.mockRejectedValue(new PaypalPermanentError(status, {}));
      await expect(adapter.verifySignature(headers, event)).rejects.toThrow(ServiceUnavailableException);
    });

    it('PayPal fora do ar: 503, para o PayPal reenviar', async () => {
      http.request.mockRejectedValue(new PaypalTransientError(503, {}));
      await expect(adapter.verifySignature(headers, event)).rejects.toThrow(ServiceUnavailableException);
    });

    it('erro de rede: 503', async () => {
      http.request.mockRejectedValue(new TypeError('fetch failed'));
      await expect(adapter.verifySignature(headers, event)).rejects.toThrow(ServiceUnavailableException);
    });
  });
});
