import { PaypalSubscriptionsAdapter } from './paypal-subscriptions.adapter';
import { PaypalHttpClient } from '../../../infra/paypal/paypal-http.client';

describe('PaypalSubscriptionsAdapter', () => {
  let http: { request: jest.Mock };
  let adapter: PaypalSubscriptionsAdapter;

  const baseInput = {
    installmentAmount: 100.5,
    totalCycles: 6,
    externalReference: 'key-1',
    description: 'Negociação #123',
    returnUrl: 'https://payment.tradestars.com.br/charge/charge-1/paypal-subscription-return?t=abc',
    cancelUrl: 'https://payment.tradestars.com.br/charge/charge-1?token=abc',
  };

  beforeEach(() => {
    http = { request: jest.fn() };
    adapter = new PaypalSubscriptionsAdapter(http as unknown as PaypalHttpClient);
  });

  describe('createSubscription', () => {
    it('cria product, plan e subscription em sequência, e devolve o link de aprovação', async () => {
      http.request
        .mockResolvedValueOnce({ id: 'product-1' })
        .mockResolvedValueOnce({ id: 'plan-1' })
        .mockResolvedValueOnce({
          id: 'sub-1',
          status: 'APPROVAL_PENDING',
          links: [{ rel: 'approve', href: 'https://paypal.com/approve/sub-1' }],
        });

      const result = await adapter.createSubscription(baseInput);

      expect(http.request).toHaveBeenNthCalledWith(
        1,
        'POST',
        '/v1/catalogs/products',
        expect.objectContaining({ name: 'Negociação #123', type: 'SERVICE' }),
        { 'PayPal-Request-Id': 'product-key-1' },
      );
      expect(http.request).toHaveBeenNthCalledWith(
        2,
        'POST',
        '/v1/billing/plans',
        expect.objectContaining({
          product_id: 'product-1',
          billing_cycles: [
            expect.objectContaining({
              total_cycles: 6,
              pricing_scheme: { fixed_price: { value: '100.50', currency_code: 'BRL' } },
            }),
          ],
        }),
        { 'PayPal-Request-Id': 'plan-key-1' },
      );
      expect(http.request).toHaveBeenNthCalledWith(
        3,
        'POST',
        '/v1/billing/subscriptions',
        expect.objectContaining({
          plan_id: 'plan-1',
          application_context: expect.objectContaining({
            return_url: baseInput.returnUrl,
            cancel_url: baseInput.cancelUrl,
          }),
        }),
        { 'PayPal-Request-Id': 'sub-key-1' },
      );
      expect(result).toEqual({
        subscriptionId: 'sub-1',
        checkoutUrl: 'https://paypal.com/approve/sub-1',
        raw: expect.objectContaining({ id: 'sub-1' }),
      });
    });

    it('usa a moeda informada no lugar de BRL quando currency é passado', async () => {
      http.request
        .mockResolvedValueOnce({ id: 'product-1' })
        .mockResolvedValueOnce({ id: 'plan-1' })
        .mockResolvedValueOnce({
          id: 'sub-1',
          status: 'APPROVAL_PENDING',
          links: [{ rel: 'approve', href: 'https://paypal.com/approve/sub-1' }],
        });

      await adapter.createSubscription({ ...baseInput, currency: 'USD' });

      expect(http.request).toHaveBeenNthCalledWith(
        2,
        'POST',
        '/v1/billing/plans',
        expect.objectContaining({
          billing_cycles: [
            expect.objectContaining({
              pricing_scheme: { fixed_price: { value: '100.50', currency_code: 'USD' } },
            }),
          ],
        }),
        { 'PayPal-Request-Id': 'plan-key-1' },
      );
    });

    it('lança erro se a subscription não trouxer o link de aprovação', async () => {
      http.request
        .mockResolvedValueOnce({ id: 'product-1' })
        .mockResolvedValueOnce({ id: 'plan-1' })
        .mockResolvedValueOnce({ id: 'sub-1', status: 'APPROVAL_PENDING', links: [] });

      await expect(adapter.createSubscription(baseInput)).rejects.toThrow('link de aprovação');
    });
  });

  describe('getSubscription', () => {
    it('consulta e mapeia o status atual da assinatura (ACTIVE -> CONFIRMED)', async () => {
      http.request.mockResolvedValue({ id: 'sub-1', status: 'ACTIVE' });

      const result = await adapter.getSubscription('sub-1');

      expect(http.request).toHaveBeenCalledWith('GET', '/v1/billing/subscriptions/sub-1');
      expect(result.status).toBe('CONFIRMED');
    });
  });

  describe('cancelSubscription', () => {
    it('chama o cancel da assinatura com o motivo informado', async () => {
      http.request.mockResolvedValue(undefined);

      await adapter.cancelSubscription('sub-1', 'Negociação encerrada');

      expect(http.request).toHaveBeenCalledWith('POST', '/v1/billing/subscriptions/sub-1/cancel', {
        reason: 'Negociação encerrada',
      });
    });

    it('usa um motivo padrão quando nenhum é informado', async () => {
      http.request.mockResolvedValue(undefined);

      await adapter.cancelSubscription('sub-1');

      expect(http.request).toHaveBeenCalledWith('POST', '/v1/billing/subscriptions/sub-1/cancel', {
        reason: 'Cancelado pelo operador',
      });
    });
  });
});
