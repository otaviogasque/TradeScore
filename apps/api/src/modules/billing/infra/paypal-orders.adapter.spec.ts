import { PaypalOrdersAdapter } from './paypal-orders.adapter';
import { PaypalHttpClient } from '../../../infra/paypal/paypal-http.client';

describe('PaypalOrdersAdapter', () => {
  let http: { request: jest.Mock };
  let adapter: PaypalOrdersAdapter;

  const baseInput = {
    amount: 199.9,
    externalReference: 'key-1',
    description: 'Cobrança teste',
    returnUrl: 'https://payment.tradestars.com.br/charge/charge-1/paypal-return?t=abc',
    cancelUrl: 'https://payment.tradestars.com.br/charge/charge-1?token=abc',
  };

  beforeEach(() => {
    http = { request: jest.fn() };
    adapter = new PaypalOrdersAdapter(http as unknown as PaypalHttpClient);
  });

  describe('createOrder', () => {
    it('envia o valor formatado e os application_context corretos', async () => {
      http.request.mockResolvedValue({
        id: 'order-1',
        status: 'CREATED',
        links: [{ rel: 'approve', href: 'https://paypal.com/approve/order-1' }],
      });

      const result = await adapter.createOrder(baseInput);

      expect(http.request).toHaveBeenCalledWith(
        'POST',
        '/v2/checkout/orders',
        expect.objectContaining({
          intent: 'CAPTURE',
          purchase_units: [
            expect.objectContaining({
              reference_id: 'key-1',
              amount: { currency_code: 'BRL', value: '199.90' },
            }),
          ],
          application_context: expect.objectContaining({
            return_url: baseInput.returnUrl,
            cancel_url: baseInput.cancelUrl,
          }),
        }),
        { 'PayPal-Request-Id': 'key-1' },
      );
      expect(result).toEqual({
        externalChargeId: 'order-1',
        checkoutUrl: 'https://paypal.com/approve/order-1',
        raw: expect.objectContaining({ id: 'order-1' }),
      });
    });

    it('usa a moeda informada no lugar de BRL quando currency é passado', async () => {
      http.request.mockResolvedValue({
        id: 'order-1',
        status: 'CREATED',
        links: [{ rel: 'approve', href: 'https://paypal.com/approve/order-1' }],
      });

      await adapter.createOrder({ ...baseInput, currency: 'EUR' });

      expect(http.request).toHaveBeenCalledWith(
        'POST',
        '/v2/checkout/orders',
        expect.objectContaining({
          purchase_units: [
            expect.objectContaining({
              amount: { currency_code: 'EUR', value: '199.90' },
            }),
          ],
        }),
        { 'PayPal-Request-Id': 'key-1' },
      );
    });

    it('lança erro se a resposta não trouxer o link de aprovação', async () => {
      http.request.mockResolvedValue({ id: 'order-1', status: 'CREATED', links: [] });

      await expect(adapter.createOrder(baseInput)).rejects.toThrow('link de aprovação');
    });
  });

  describe('captureOrder', () => {
    it('mapeia status COMPLETED para CONFIRMED', async () => {
      http.request.mockResolvedValue({ id: 'order-1', status: 'COMPLETED' });

      const result = await adapter.captureOrder('order-1');

      expect(http.request).toHaveBeenCalledWith('POST', '/v2/checkout/orders/order-1/capture', {});
      expect(result.status).toBe('CONFIRMED');
    });

    it('mapeia status desconhecido para FAILED', async () => {
      http.request.mockResolvedValue({ id: 'order-1', status: 'SOMETHING_ELSE' });

      const result = await adapter.captureOrder('order-1');

      expect(result.status).toBe('FAILED');
    });
  });

  describe('getOrder', () => {
    it('consulta a order e mapeia o status atual', async () => {
      http.request.mockResolvedValue({ id: 'order-1', status: 'APPROVED' });

      const result = await adapter.getOrder('order-1');

      expect(http.request).toHaveBeenCalledWith('GET', '/v2/checkout/orders/order-1');
      expect(result.status).toBe('PROCESSING');
    });
  });
});
