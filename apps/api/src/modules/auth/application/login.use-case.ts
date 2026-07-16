import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { AuthRepository } from '../infra/auth.repository';
import { AuditRepository } from '../../audit/infra/audit.repository';
import { AuthTokens } from '../domain/auth.entity';

const ROLE_MAP: Record<string, string> = {
  ADMIN: 'admin',
  MANAGER: 'gestor',
  OPERATOR: 'operador',
  DEV: 'dev',
};

@Injectable()
export class LoginUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(email: string, password: string): Promise<AuthTokens> {
    const user = await this.authRepository.findByEmail(email);
    if (!user) throw new UnauthorizedException('Credenciais inválidas');

    const passwordMatch = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatch) throw new UnauthorizedException('Credenciais inválidas');

    const payload = { sub: user.id, email: user.email, role: user.role };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: '7d',
    });

    const refreshTokenHash = createHash('sha256').update(refreshToken).digest('hex');
    await this.authRepository.saveRefreshTokenHash(user.id, refreshTokenHash);

    this.auditRepository
      .create({ userId: user.id, action: 'Login', module: 'auth', details: `Login de ${user.email}` })
      .catch(() => {});

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: ROLE_MAP[user.role] ?? user.role.toLowerCase(),
      },
    };
  }
}
