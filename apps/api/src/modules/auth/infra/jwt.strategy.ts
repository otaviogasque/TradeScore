import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { AuthRepository } from './auth.repository';

// Lê o JWT do cookie HTTP-Only como fallback ao header Authorization Bearer
const fromCookie = (req: Request): string | null =>
  req?.cookies?.access_token ?? null;

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly authRepository: AuthRepository) {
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
    const user = await this.authRepository.findById(payload.sub);

    if (!user || user.deletedAt || user.status === 'INACTIVE') {
      throw new UnauthorizedException('Usuário inativo ou não encontrado');
    }

    // Role e customPermissions sempre vêm do banco — mudanças de permissão têm efeito imediato
    return { id: user.id, email: user.email, role: user.role, customPermissions: user.customPermissions };
  }
}
