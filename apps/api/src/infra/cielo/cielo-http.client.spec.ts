import { CieloHttpClient } from './cielo-http.client';
import { CieloPermanentError, CieloTransientError } from './cielo-errors';

describe('CieloHttpClient', () => {
  let client: CieloHttpClient;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env.CIELO_MERCHANT_ID_SANDBOX = 'test-merchant-id';
    process.env.CIELO_MERCHANT_KEY_SANDBOX = 'test-merchant-key';
    process.env.CIELO_BASE_URL_SANDBOX = 'https://apisandbox.cieloecommerce.cielo.com.br';
    fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
    client = new CieloHttpClient();
  });

  afterEach(() => {
    delete process.env.CIELO_MERCHANT_ID_SANDBOX;
    delete process.env.CIELO_MERCHANT_KEY_SANDBOX;
    delete process.env.CIELO_BASE_URL_SANDBOX;
    jest.restoreAllMocks();
  });

  function jsonResponse(status: number, body: unknown) {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    };
  }

  it('lança erro se as credenciais/URL não estiverem configuradas', async () => {
    delete process.env.CIELO_MERCHANT_ID_SANDBOX;
    await expect(client.request('POST', '/1/sales/', {})).rejects.toThrow(
      'Cielo não configurada',
    );
  });

  it('converte a resposta PascalCase da Cielo para camelCase', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(201, {
        MerchantOrderId: 'order-1',
        Payment: { PaymentId: 'pay_123', Status: 2, ReturnMessage: 'Operation Successful' },
      }),
    );

    const result = await client.request('POST', '/1/sales/', {});

    expect(result).toEqual({
      merchantOrderId: 'order-1',
      payment: { paymentId: 'pay_123', status: 2, returnMessage: 'Operation Successful' },
    });
  });

  it('envia MerchantId/MerchantKey nos headers', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { Payment: { PaymentId: 'pay_1', Status: 2 } }));

    await client.request('POST', '/1/sales/', { MerchantOrderId: 'order-1' });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://apisandbox.cieloecommerce.cielo.com.br/1/sales/',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          MerchantId: 'test-merchant-id',
          MerchantKey: 'test-merchant-key',
        }),
      }),
    );
  });

  it('faz retry em erro transitório (429) até obter sucesso', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(429, [{ Code: 1, Message: 'rate limited' }]))
      .mockResolvedValueOnce(jsonResponse(201, { Payment: { PaymentId: 'pay_456', Status: 2 } }));

    const result: any = await client.request('POST', '/1/sales/', {});

    expect(result.payment.paymentId).toBe('pay_456');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('faz retry em erro 500 e esgota tentativas propagando CieloTransientError', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, [{ Code: 500, Message: 'internal' }]));

    await expect(client.request('POST', '/1/sales/', {})).rejects.toThrow(CieloTransientError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('não faz retry em erro definitivo (400) e propaga CieloPermanentError', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(400, [{ Code: 100, Message: 'invalid' }]));

    await expect(client.request('POST', '/1/sales/', {})).rejects.toThrow(CieloPermanentError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
