import { generateCheckoutLinkToken, verifyCheckoutLinkToken } from './checkout-link-token';

describe('checkout-link-token', () => {
  const ORIGINAL_ENV = process.env.CHECKOUT_LINK_SECRET_SANDBOX;

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = 'a'.repeat(64);
  });

  afterAll(() => {
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = ORIGINAL_ENV;
  });

  it('gera um token válido para a cobrança correta', () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    expect(verifyCheckoutLinkToken('charge-1', token)).toBe(true);
  });

  it('rejeita o token quando usado para outra cobrança', () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    expect(verifyCheckoutLinkToken('charge-2', token)).toBe(false);
  });

  it('rejeita token expirado', () => {
    const { token } = generateCheckoutLinkToken('charge-1', -1000);
    expect(verifyCheckoutLinkToken('charge-1', token)).toBe(false);
  });

  it('rejeita token ausente', () => {
    expect(verifyCheckoutLinkToken('charge-1', undefined)).toBe(false);
  });

  it('rejeita token malformado', () => {
    expect(verifyCheckoutLinkToken('charge-1', 'lixo-invalido')).toBe(false);
  });

  it('rejeita token assinado com um segredo diferente', () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = 'b'.repeat(64);
    expect(verifyCheckoutLinkToken('charge-1', token)).toBe(false);
  });

  it('lança erro claro quando o segredo não está configurado', () => {
    delete process.env.CHECKOUT_LINK_SECRET_SANDBOX;
    expect(() => generateCheckoutLinkToken('charge-1')).toThrow(/CHECKOUT_LINK_SECRET_SANDBOX/);
  });
});
