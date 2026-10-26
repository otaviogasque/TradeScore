import { createHmac, timingSafeEqual } from 'crypto';
import { gatewayEnv, gatewayEnvName } from '../../../shared/utils/gateway-env';

// Token stateless de acesso ao link público de pagamento de UMA cobrança (Charge) —
// não exige nenhuma coluna nova no banco. Formato:
// base64url(`${expiresAtEpochMs}.${assinaturaHex}`), onde a assinatura é
// HMAC-SHA256(CHECKOUT_LINK_SECRET, `${chargeId}:${expiresAtEpochMs}`).
// A verificação recalcula a assinatura a partir do chargeId da própria URL — por isso
// o token não pode ser reaproveitado para outra cobrança. Cada forma de pagamento
// configurada numa negociação tem seu próprio link/token, nunca um único link
// cobrindo todas as cobranças da negociação de uma vez.

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

function getSecret(): string {
  const secret = gatewayEnv('checkout', 'CHECKOUT_LINK_SECRET');
  if (!secret) {
    throw new Error(
      `${gatewayEnvName('checkout', 'CHECKOUT_LINK_SECRET')} não configurado — defina uma string aleatória de pelo menos 32 bytes.`,
    );
  }
  return secret;
}

function sign(chargeId: string, expiresAt: number): string {
  return createHmac('sha256', getSecret()).update(`${chargeId}:${expiresAt}`).digest('hex');
}

export interface CheckoutLinkToken {
  token: string;
  expiresAt: Date;
}

export function generateCheckoutLinkToken(
  chargeId: string,
  ttlMs: number = DEFAULT_TTL_MS,
): CheckoutLinkToken {
  const expiresAt = Date.now() + ttlMs;
  const signature = sign(chargeId, expiresAt);
  const token = Buffer.from(`${expiresAt}.${signature}`, 'utf8').toString('base64url');
  return { token, expiresAt: new Date(expiresAt) };
}

export function verifyCheckoutLinkToken(chargeId: string, token: string | undefined): boolean {
  if (!token) return false;

  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const separatorIndex = decoded.indexOf('.');
    if (separatorIndex === -1) return false;

    const expiresAtRaw = decoded.slice(0, separatorIndex);
    const signature = decoded.slice(separatorIndex + 1);
    const expiresAt = Number(expiresAtRaw);
    if (!Number.isFinite(expiresAt) || !signature) return false;
    if (Date.now() > expiresAt) return false;

    const expected = Buffer.from(sign(chargeId, expiresAt), 'hex');
    const actual = Buffer.from(signature, 'hex');
    if (expected.length !== actual.length) return false;

    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}
