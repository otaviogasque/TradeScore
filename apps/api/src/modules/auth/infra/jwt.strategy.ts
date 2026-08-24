import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { AuthRepository } from './auth.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

// Lê o JWT do cookie HTTP-Only como fallback ao header Authorization Bearer
const fromCookie = (req: Request): string | null =>
  req?.cookies?.access_token ?? null;

export const JWT_USER_CACHE_PREFIX = 'jwt-user:';
const JWT_USER_CACHE_TTL_MS = 30_000;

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

  async validate(payload: { sub: string; email: string; role: string }) {
    // Rodava em TODA requisição autenticada — 30s de cache tira essa query do
    // caminho crítico sem abrir brecha: qualquer mutação que afete acesso
    // (papel, permissões, ativar/desativar, exclusão) invalida a entrada desse
    // usuário na hora (ver UpdateUserUseCase/UpdateUserPermissionsUseCase/
    // DeleteUserUseCase/SyncSpotUsersUseCase) — o TTL só cobre o pior caso de
    // uma mudança feita fora desses fluxos.
    const user = await this.cache.getOrSet(
      `${JWT_USER_CACHE_PREFIX}${payload.sub}`,
      JWT_USER_CACHE_TTL_MS,
      () => this.authRepository.findById(payload.sub),
    );

    if (!user || user.deletedAt || user.status === 'INACTIVE') {
      throw new UnauthorizedException('Usuário inativo ou não encontrado');
    }

    // Role e customPermissions sempre vêm do banco (ou do cache de 30s acima) —
    // mudanças de permissão têm efeito imediato ou em até 30s.
    return { id: user.id, email: user.email, role: user.role, customPermissions: user.customPermissions };
  }
}
