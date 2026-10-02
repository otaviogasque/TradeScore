import { createHash } from 'crypto';

/**
 * Sessão = o par (access token, refresh token) emitido junto, no login ou na
 * renovação. O único registro dela no servidor é `users.refreshTokenHash`.
 *
 * O access token carrega `sid`, um pedaço do hash do refresh token que nasceu
 * com ele, e só vale enquanto esse hash for o gravado no usuário (ver
 * JwtStrategy.validate). Daí saem as três revogações, sem tabela nova:
 *
 *   logout     → hash vira null   → nenhum access token passa
 *   renovação  → hash é trocado   → o access token anterior para de valer
 *   novo login → hash é trocado   → a sessão anterior cai (já era assim para o
 *                                   refresh token: o usuário tem um slot só)
 *
 * Por que não a denylist em memória que havia antes (VULN-001, 28/09/2026): em
 * serverless cada instância tem a sua, e ela morre com a instância — o logout
 * gravava o token revogado numa instância e a requisição seguinte caía em outra.
 * E nem isso acontecia: a rota de logout é pública, `req.user` vinha vazio e o
 * logout não revogava nada, nem o refresh token.
 *
 * `sid` vai no payload do JWT, que é legível por quem tem o token. É um hash de
 * um hash, truncado: não dá para chegar ao refresh token a partir dele.
 */
export function hashRefreshToken(refreshToken: string): string {
  return createHash('sha256').update(refreshToken).digest('hex');
}

export function sessionIdFromRefreshHash(refreshTokenHash: string): string {
  return createHash('sha256').update(`sid:${refreshTokenHash}`).digest('hex').slice(0, 32);
}

/** O access token pertence à sessão atual do usuário? */
export function isCurrentSession(
  payloadSid: unknown,
  storedRefreshTokenHash: string | null | undefined,
): boolean {
  if (typeof payloadSid !== 'string' || !payloadSid) return false;
  if (!storedRefreshTokenHash) return false;
  return sessionIdFromRefreshHash(storedRefreshTokenHash) === payloadSid;
}
