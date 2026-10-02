import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { AuthRepository } from './auth.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { isCurrentSession } from '../domain/session';

// Lê o JWT do cookie HTTP-Only como fallback ao header Authorization Bearer
const fromCookie = (req: Request): string | null =>
  req?.cookies?.access_token ?? null;

export const JWT_USER_CACHE_PREFIX = 'jwt-user:';
// 10s e não mais 30s (02/10/2026): é o atraso máximo para outra instância
// enxergar um logout ou uma desativação. Custo: uma query por usuário a cada 10s
// por instância.
const JWT_USER_CACHE_TTL_MS = 10_000;

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly cache: TtlCacheService,
  ) {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET não configurado — defina a variável de ambiente antes de iniciar o servidor.');
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        fromCookie,
      ]),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: { sub: string; email: string; role: string; sid?: string }) {
    // Rodava em TODA requisição autenticada — o cache tira essa query do
    // caminho crítico. Mutações que afetam acesso (papel, permissões,
    // ativar/desativar, exclusão, logout) invalidam a entrada desse usuário na
    // hora, mas SÓ na instância que atendeu a mutação: o cache é memória do
    // processo, e em serverless há várias. O TTL é, portanto, o atraso máximo com
    // que as outras instâncias enxergam uma revogação.
    const chave = `${JWT_USER_CACHE_PREFIX}${payload.sub}`;
    let user = await this.cache.getOrSet(chave, JWT_USER_CACHE_TTL_MS, () =>
      this.authRepository.findById(payload.sub),
    );

    // Sessão diferente da cacheada pode ser só cache velho: login ou renovação
    // feitos em OUTRA instância trocaram o hash. Relê uma vez antes de recusar —
    // senão o token recém-emitido levaria 401, o front renovaria de novo, e as
    // instâncias se alternariam recusando-se umas às outras. O cache só tolera
    // atraso no sentido de aceitar a sessão que ele conhece, nunca de recusar a
    // nova.
    if (user && !isCurrentSession(payload.sid, user.refreshTokenHash)) {
      this.cache.invalidate(chave);
      user = await this.cache.getOrSet(chave, JWT_USER_CACHE_TTL_MS, () =>
        this.authRepository.findById(payload.sub),
      );
    }

    if (!user || user.deletedAt || user.status === 'INACTIVE') {
      throw new UnauthorizedException('Usuário inativo ou não encontrado');
    }

    // VULN-001: o token só vale enquanto a sessão que o emitiu existir. Logout,
    // renovação e novo login trocam ou apagam o hash (ver domain/session.ts).
    // Token sem `sid` é anterior a esta regra e também cai — o front renova
    // sozinho no 401, então quem estava logado nem percebe.
    if (!isCurrentSession(payload.sid, user.refreshTokenHash)) {
      throw new UnauthorizedException('Sessão encerrada');
    }

    // Role e customPermissions sempre vêm do banco (ou do cache acima) —
    // mudanças de permissão têm efeito imediato nesta instância e em até
    // JWT_USER_CACHE_TTL_MS nas outras.
    // `sid` segue para a auditoria (AuditInterceptor): é o que liga cada ação à
    // sessão que a fez.
    return { id: user.id, email: user.email, role: user.role, customPermissions: user.customPermissions, sid: payload.sid };
  }
}
