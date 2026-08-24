import { AsaasHttpClient } from './asaas-http.client';
import { AsaasPermanentError, AsaasTransientError } from './asaas-errors';

describe('AsaasHttpClient', () => {
  let client: AsaasHttpClient;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env.ASAAS_API_KEY_SANDBOX = 'test-api-key';
    process.env.ASAAS_BASE_URL_SANDBOX = 'https://sandbox.asaas.com/api/v3';
    fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
    client = new AsaasHttpClient();
  });

  afterEach(() => {
    delete process.env.ASAAS_API_KEY_SANDBOX;
    delete process.env.ASAAS_BASE_URL_SANDBOX;
    jest.restoreAllMocks();
  });

  function jsonResponse(status: number, body: unknown) {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    };
  }

  it('lança erro se ASAAS_API_KEY_SANDBOX/ASAAS_BASE_URL_SANDBOX não estiverem configurados', async () => {
    delete process.env.ASAAS_API_KEY_SANDBOX;
    await expect(client.request('GET', '/payments/1')).rejects.toThrow(
      'Asaas não configurado',
    );
  });

  it('retorna o corpo da resposta em caso de sucesso', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 'pay_123' }));

    const result = await client.request('GET', '/payments/pay_123');

    expect(result).toEqual({ id: 'pay_123' });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://sandbox.asaas.com/api/v3/payments/pay_123',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ access_token: 'test-api-key' }),
      }),
    );
  });

  it('faz retry em erro transitório (429) até obter sucesso', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(429, { error: 'rate limited' }))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'pay_456' }));

    const result = await client.request('POST', '/payments', { value: 100 });

    expect(result).toEqual({ id: 'pay_456' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('faz retry em erro 500 e esgota tentativas propagando AsaasTransientError', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, { error: 'internal' }));

    await expect(client.request('POST', '/payments', {})).rejects.toThrow(
      AsaasTransientError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('não faz retry em erro definitivo (400) e propaga AsaasPermanentError', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { error: 'invalid' }));

    await expect(client.request('POST', '/payments', {})).rejects.toThrow(
      AsaasPermanentError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
