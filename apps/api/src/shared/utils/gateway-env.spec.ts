import { gatewayEnv, gatewayEnvName, gatewayMode } from './gateway-env';

describe('gateway-env — produção primeiro, sandbox como reserva', () => {
  const sandboxAsaas = {
    ASAAS_API_KEY_SANDBOX: 'chave-teste',
    ASAAS_BASE_URL_SANDBOX: 'https://sandbox.asaas.com/api/v3',
    ASAAS_WEBHOOK_TOKEN_SANDBOX: 'token-teste',
  };
  const producaoAsaas = {
    ASAAS_API_KEY: 'chave-real',
    ASAAS_BASE_URL: 'https://api.asaas.com/v3',
    ASAAS_WEBHOOK_TOKEN: 'token-real',
  };

  it('só sandbox configurado: usa sandbox (comportamento de antes)', () => {
    const env = { ...sandboxAsaas };
    expect(gatewayMode('asaas', env)).toBe('sandbox');
    expect(gatewayEnv('asaas', 'ASAAS_API_KEY', env)).toBe('chave-teste');
    expect(gatewayEnvName('asaas', 'ASAAS_API_KEY', env)).toBe('ASAAS_API_KEY_SANDBOX');
  });

  it('produção completa: usa produção, mesmo com sandbox também configurado', () => {
    const env = { ...sandboxAsaas, ...producaoAsaas };
    expect(gatewayMode('asaas', env)).toBe('producao');
    expect(gatewayEnv('asaas', 'ASAAS_API_KEY', env)).toBe('chave-real');
    expect(gatewayEnv('asaas', 'ASAAS_BASE_URL', env)).toBe('https://api.asaas.com/v3');
  });

  it('produção incompleta: o grupo INTEIRO fica no sandbox (nunca mistura chave real com URL de teste)', () => {
    const env = { ...sandboxAsaas, ASAAS_API_KEY: 'chave-real', ASAAS_BASE_URL: '' };
    expect(gatewayMode('asaas', env)).toBe('sandbox');
    expect(gatewayEnv('asaas', 'ASAAS_API_KEY', env)).toBe('chave-teste');
  });

  it('grupos são independentes: Asaas em produção não muda o PayPal', () => {
    const env = { ...producaoAsaas, PAYPAL_CLIENT_ID_SANDBOX: 'pp-teste' };
    expect(gatewayMode('asaas', env)).toBe('producao');
    expect(gatewayMode('paypal', env)).toBe('sandbox');
    expect(gatewayEnv('paypal', 'PAYPAL_CLIENT_ID', env)).toBe('pp-teste');
  });

  it('nada configurado: undefined (quem chama mostra o erro com o nome certo)', () => {
    expect(gatewayEnv('cielo', 'CIELO_MERCHANT_ID', {})).toBeUndefined();
    expect(gatewayEnvName('cielo', 'CIELO_MERCHANT_ID', {})).toBe('CIELO_MERCHANT_ID_SANDBOX');
  });
});
