import { PaypalHttpClient } from './paypal-http.client';
import { PaypalPermanentError, PaypalTransientError } from './paypal-errors';

describe('PaypalHttpClient', () => {
  let client: PaypalHttpClient;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env.PAYPAL_CLIENT_ID_SANDBOX = 'test-client-id';
    process.env.PAYPAL_CLIENT_SECRET_SANDBOX = 'test-client-secret';
    process.env.PAYPAL_BASE_URL_SANDBOX = 'https://api-m.sandbox.paypal.com';
    fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
    client = new PaypalHttpClient();
  });

  afterEach(() => {
    delete process.env.PAYPAL_CLIENT_ID_SANDBOX;
    delete process.env.PAYPAL_CLIENT_SECRET_SANDBOX;
    delete process.env.PAYPAL_BASE_URL_SANDBOX;
    jest.restoreAllMocks();
  });

  function jsonResponse(status: number, body: unknown) {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    };
  }

  function tokenResponse() {
    return jsonResponse(200, { access_token: 'token-abc', expires_in: 32400 });
  }

  it('lança erro se as credenciais/URL não estiverem configuradas', async () => {
    delete process.env.PAYPAL_CLIENT_ID_SANDBOX;
    await expect(client.request('GET', '/v2/checkout/orders/1')).rejects.toThrow(
      'PayPal não configurado',
    );
  });

  it('busca um access token via client_credentials antes da chamada real', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(jsonResponse(200, { id: 'order-1' }));

    const result = await client.request('GET', '/v2/checkout/orders/order-1');

    expect(result).toEqual({ id: 'order-1' });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://api-m.sandbox.paypal.com/v1/oauth2/token',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://api-m.sandbox.paypal.com/v2/checkout/orders/order-1',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer token-abc' }),
      }),
    );
  });

  it('reaproveita o token em cache entre chamadas, sem buscar de novo', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(jsonResponse(200, { id: 'order-1' }))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'order-2' }));

    await client.request('GET', '/v2/checkout/orders/order-1');
    await client.request('GET', '/v2/checkout/orders/order-2');

    const tokenCalls = fetchMock.mock.calls.filter(([url]) => url.includes('/oauth2/token'));
    expect(tokenCalls).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('faz retry em erro transitório (429) até obter sucesso', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(jsonResponse(429, { name: 'RATE_LIMIT_REACHED' }))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'order-1' }));

    const result: any = await client.request('POST', '/v2/checkout/orders', {});

    expect(result.id).toBe('order-1');
  });

  it('faz retry em erro 500 e esgota tentativas propagando PaypalTransientError', async () => {
    fetchMock.mockResolvedValueOnce(tokenResponse());
    fetchMock.mockResolvedValue(jsonResponse(500, { name: 'INTERNAL_SERVER_ERROR' }));

    await expect(client.request('POST', '/v2/checkout/orders', {})).rejects.toThrow(PaypalTransientError);
  });

  it('não faz retry em erro definitivo (400) e propaga PaypalPermanentError', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(jsonResponse(400, { name: 'INVALID_REQUEST' }));

    await expect(client.request('POST', '/v2/checkout/orders', {})).rejects.toThrow(PaypalPermanentError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
