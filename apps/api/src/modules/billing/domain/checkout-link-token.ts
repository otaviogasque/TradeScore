import { createHmac, timingSafeEqual } from 'crypto';

// Token stateless de acesso ao checkout público de uma negociação — não exige nenhuma
// coluna nova no banco. Formato: base64url(`${expiresAtEpochMs}.${assinaturaHex}`),
// onde a assinatura é HMAC-SHA256(CHECKOUT_LINK_SECRET, `${negotiationId}:${expiresAtEpochMs}`).
// A verificação recalcula a assinatura a partir do negotiationId da própria URL — por isso
// o token não pode ser reaproveitado para outra negociação.

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

function getSecret(): string {
  const secret = process.env.CHECKOUT_LINK_SECRET;
  if (!secret) {
    throw new Error(
      'CHECKOUT_LINK_SECRET não configurado — defina uma string aleatória de pelo menos 32 bytes.',
    );
  }
  return secret;
}

function sign(negotiationId: string, expiresAt: number): string {
  return createHmac('sha256', getSecret()).update(`${negotiationId}:${expiresAt}`).digest('hex');
}

export interface CheckoutLinkToken {
  token: string;
  expiresAt: Date;
}

export function generateCheckoutLinkToken(
  negotiationId: string,
  ttlMs: number = DEFAULT_TTL_MS,
): CheckoutLinkToken {
  const expiresAt = Date.now() + ttlMs;
  const signature = sign(negotiationId, expiresAt);
  const token = Buffer.from(`${expiresAt}.${signature}`, 'utf8').toString('base64url');
  return { token, expiresAt: new Date(expiresAt) };
}

export function verifyCheckoutLinkToken(negotiationId: string, token: string | undefined): boolean {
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

    const expected = Buffer.from(sign(negotiationId, expiresAt), 'hex');
    const actual = Buffer.from(signature, 'hex');
    if (expected.length !== actual.length) return false;

    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}
