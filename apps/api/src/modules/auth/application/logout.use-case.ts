import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthRepository } from '../infra/auth.repository';
import { AuditRepository } from '../../audit/infra/audit.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { JWT_USER_CACHE_PREFIX } from '../infra/jwt.strategy';

/**
 * Encerra a sessão no servidor: apaga o hash do refresh token, e com ele todo
 * access token emitido para essa sessão para de valer (ver domain/session.ts).
 *
 * A rota de logout é pública — tem de funcionar com o access token já vencido,
 * senão quem volta de um intervalo não consegue sair. Por isso o usuário não vem
 * de `req.user` (o guard nem roda), e sim dos próprios tokens, com a assinatura
 * conferida. Até 02/10/2026 o controller lia `req.user`, que em rota pública é
 * sempre vazio: o logout apagava os cookies do navegador e não revogava nada no
 * servidor (VULN-001).
 *
 * Vencido é aceito; assinatura inválida, não — senão qualquer um derrubaria a
 * sessão de outra pessoa forjando um token com o `sub` dela.
 */
@Injectable()
export class LogoutUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly auditRepository: AuditRepository,
    private readonly jwtService: JwtService,
    private readonly cache: TtlCacheService,
  ) {}

  async execute(tokens: { accessToken?: string; refreshToken?: string }): Promise<void> {
    const userId = this.resolveUserId(tokens);
    if (!userId) return;

    await this.authRepository.saveRefreshTokenHash(userId, null);
    this.cache.invalidate(`${JWT_USER_CACHE_PREFIX}${userId}`);
    this.auditRepository
      .create({ userId, action: 'Logout', module: 'auth', details: 'Logout realizado' })
      .catch(() => {});
  }

  private resolveUserId(tokens: { accessToken?: string; refreshToken?: string }): string | null {
    const candidatos: Array<[string | undefined, string | undefined]> = [
      [tokens.accessToken, process.env.JWT_SECRET],
      [tokens.refreshToken, process.env.JWT_REFRESH_SECRET],
    ];
    for (const [token, secret] of candidatos) {
      if (!token || !secret) continue;
      try {
        const payload = this.jwtService.verify<{ sub?: string }>(token, { secret, ignoreExpiration: true });
        if (typeof payload.sub === 'string' && payload.sub) return payload.sub;
      } catch {
        // assinatura inválida ou token malformado — tenta o próximo
      }
    }
    return null;
  }
}
