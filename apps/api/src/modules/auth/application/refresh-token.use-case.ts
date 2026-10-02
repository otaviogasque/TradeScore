import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { AuthRepository } from '../infra/auth.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { JWT_USER_CACHE_PREFIX } from '../infra/jwt.strategy';
import { hashRefreshToken, sessionIdFromRefreshHash } from '../domain/session';

@Injectable()
export class RefreshTokenUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly cache: TtlCacheService,
  ) {}

  async execute(refreshToken: string) {
    let payload: { sub: string; email: string; role: string };
    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
    } catch {
      throw new UnauthorizedException();
    }

    const user = await this.authRepository.findById(payload.sub);
    if (!user || !user.refreshTokenHash) throw new UnauthorizedException();

    if (hashRefreshToken(refreshToken) !== user.refreshTokenHash) throw new UnauthorizedException();

    // Mesma checagem do JwtStrategy: sem ela, um usuário desativado depois do
    // login seguia renovando a sessão a cada 7 dias, para sempre.
    if (user.deletedAt || user.status === 'INACTIVE') throw new UnauthorizedException();

    const newPayload = { sub: user.id, email: user.email, role: user.role };

    const newRefreshToken = this.jwtService.sign(newPayload, {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: '7d',
      // Sem jti, renovar no mesmo segundo do login gerava um refresh token
      // IDÊNTICO ao anterior (mesmo payload, mesmo iat): a rotação não rotacionava
      // e o token velho seguia valendo. Pego pelo teste de logout.
      jwtid: randomUUID(),
    });
    const newRefreshTokenHash = hashRefreshToken(newRefreshToken);
    const accessToken = this.jwtService.sign({ ...newPayload, sid: sessionIdFromRefreshHash(newRefreshTokenHash) });

    await this.authRepository.saveRefreshTokenHash(user.id, newRefreshTokenHash);
    // O hash mudou; sem isso esta instância validaria o novo access token contra
    // o hash antigo em cache e recusaria a sessão que acabou de renovar.
    this.cache.invalidate(`${JWT_USER_CACHE_PREFIX}${user.id}`);

    return { accessToken, refreshToken: newRefreshToken };
  }
}
