import { generateCheckoutLinkToken, verifyCheckoutLinkToken } from './checkout-link-token';

describe('checkout-link-token', () => {
  const ORIGINAL_ENV = process.env.CHECKOUT_LINK_SECRET;

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET = 'a'.repeat(64);
  });

  afterAll(() => {
    process.env.CHECKOUT_LINK_SECRET = ORIGINAL_ENV;
  });

  it('gera um token válido para a negociação correta', () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    expect(verifyCheckoutLinkToken('negotiation-1', token)).toBe(true);
  });

  it('rejeita o token quando usado para outra negociação', () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    expect(verifyCheckoutLinkToken('negotiation-2', token)).toBe(false);
  });

  it('rejeita token expirado', () => {
    const { token } = generateCheckoutLinkToken('negotiation-1', -1000);
    expect(verifyCheckoutLinkToken('negotiation-1', token)).toBe(false);
  });

  it('rejeita token ausente', () => {
    expect(verifyCheckoutLinkToken('negotiation-1', undefined)).toBe(false);
  });

  it('rejeita token malformado', () => {
    expect(verifyCheckoutLinkToken('negotiation-1', 'lixo-invalido')).toBe(false);
  });

  it('rejeita token assinado com um segredo diferente', () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    process.env.CHECKOUT_LINK_SECRET = 'b'.repeat(64);
    expect(verifyCheckoutLinkToken('negotiation-1', token)).toBe(false);
  });

  it('lança erro claro quando o segredo não está configurado', () => {
    delete process.env.CHECKOUT_LINK_SECRET;
    expect(() => generateCheckoutLinkToken('negotiation-1')).toThrow(/CHECKOUT_LINK_SECRET/);
  });
});
