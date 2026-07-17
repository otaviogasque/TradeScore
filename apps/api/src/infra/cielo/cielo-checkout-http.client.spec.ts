import { CieloCheckoutHttpClient } from './cielo-checkout-http.client';
import { CieloPermanentError, CieloTransientError } from './cielo-errors';

describe('CieloCheckoutHttpClient', () => {
  let client: CieloCheckoutHttpClient;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env.CIELO_CHECKOUT_MERCHANT_ID = 'merchant-1';
    process.env.CIELO_CHECKOUT_CLIENT_ID = 'client-1';
    process.env.CIELO_CHECKOUT_CLIENT_SECRET = 'secret-1';
    process.env.CIELO_CHECKOUT_BASE_URL = 'https://cieloecommerce.cielo.com.br';
    fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
    client = new CieloCheckoutHttpClient();
  });

  afterEach(() => {
    delete process.env.CIELO_CHECKOUT_MERCHANT_ID;
    delete process.env.CIELO_CHECKOUT_CLIENT_ID;
    delete process.env.CIELO_CHECKOUT_CLIENT_SECRET;
    delete process.env.CIELO_CHECKOUT_BASE_URL;
    jest.restoreAllMocks();
  });

  function jsonResponse(status: number, body: unknown) {
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  }

  describe('createOrder', () => {
    it('lança erro se as credenciais não estiverem configuradas', async () => {
      delete process.env.CIELO_CHECKOUT_MERCHANT_ID;
      await expect(client.createOrder({})).rejects.toThrow('Cielo Checkout não configurada');
    });

    it('retorna a CheckoutUrl da resposta', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, { Settings: { CheckoutUrl: 'https://cieloecommerce.cielo.com.br/x', Profile: 'CheckoutCielo' } }),
      );

      const result = await client.createOrder({ OrderNumber: 'abc' });

      expect(result).toEqual({ checkoutUrl: 'https://cieloecommerce.cielo.com.br/x' });
    });

    it('envia o header MerchantId (sem MerchantKey — autenticação diferente da API 3.0)', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { Settings: { CheckoutUrl: 'https://x' } }));

      await client.createOrder({ OrderNumber: 'abc' });

      expect(fetchMock).toHaveBeenCalledWith(
        'https://cieloecommerce.cielo.com.br/api/public/v1/orders/',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({ MerchantId: 'merchant-1' }),
        }),
      );
    });

    it('propaga CieloPermanentError em erro definitivo (400)', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(400, { message: 'invalid' }));
      await expect(client.createOrder({})).rejects.toThrow(CieloPermanentError);
    });

    it('propaga CieloTransientError em erro transitório (503)', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(503, { message: 'unavailable' }));
      await expect(client.createOrder({})).rejects.toThrow(CieloTransientError);
    });

    it('lança erro se a resposta não trouxer CheckoutUrl', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { Settings: {} }));
      await expect(client.createOrder({})).rejects.toThrow(CieloPermanentError);
    });
  });

  describe('getOrderStatus', () => {
    it('obtém o access_token via client_credentials e consulta o pedido por número', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse(200, { access_token: 'tok-1', expires_in: 1200 }))
        .mockResolvedValueOnce(jsonResponse(200, { payment: { status: 'Paid' } }));

      const result: any = await client.getOrderStatus('order-number-123');

      expect(result).toEqual({ payment: { status: 'Paid' } });
      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        'https://cieloecommerce.cielo.com.br/api/public/v2/token',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        'https://cieloecommerce.cielo.com.br/api/public/v2/orders/order-number-123',
        expect.objectContaining({ headers: { Authorization: 'Bearer tok-1' } }),
      );
    });

    it('aceita uma URL completa em vez de um número de pedido (notificação em formato JSON)', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse(200, { access_token: 'tok-1', expires_in: 1200 }))
        .mockResolvedValueOnce(jsonResponse(200, { payment: { status: 'Denied' } }));

      await client.getOrderStatus('https://cieloecommerce.cielo.com.br/api/public/v1/orders/xyz');

      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        'https://cieloecommerce.cielo.com.br/api/public/v1/orders/xyz',
        expect.anything(),
      );
    });

    it('reutiliza o token em cache em chamadas subsequentes (não busca token de novo)', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse(200, { access_token: 'tok-1', expires_in: 1200 }))
        .mockResolvedValueOnce(jsonResponse(200, { payment: { status: 'Paid' } }))
        .mockResolvedValueOnce(jsonResponse(200, { payment: { status: 'Paid' } }));

      await client.getOrderStatus('order-1');
      await client.getOrderStatus('order-2');

      // 1 chamada de token + 2 consultas = 3 chamadas de fetch, não 4.
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('propaga erro se a obtenção do token falhar', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(401, { error: 'invalid_client' }));
      await expect(client.getOrderStatus('order-1')).rejects.toThrow(CieloPermanentError);
    });
  });
});
