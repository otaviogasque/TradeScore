import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { AuthRepository } from '../infra/auth.repository';
import { hashRefreshToken, sessionIdFromRefreshHash } from '../domain/session';
import { AuditRepository } from '../../audit/infra/audit.repository';
import { AuthTokens } from '../domain/auth.entity';

const ROLE_MAP: Record<string, string> = {
  ADMIN: 'admin',
  MANAGER: 'gestor',
  OPERATOR: 'operador',
  DEV: 'dev',
};

@Injectable()
export class SamlAuthUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly auditRepository: AuditRepository,
  ) {}

  /**
   * `origem` vai só para a auditoria do login (VULN-005): o registro "Login SAML"
   * guarda em que navegador e IP a sessão NASCEU, e é contra ele que se compara
   * uma ação suspeita feita com o mesmo `sessionId`.
   */
  async execute(profile: any, origem: { ipAddress?: string; userAgent?: string } = {}): Promise<AuthTokens> {
    const raw = this.extractEmail(profile);
    const email = this.validateEmail(raw);
    if (!email) throw new UnauthorizedException('Email não encontrado no perfil SAML');

    const name = this.extractName(profile) || email;
    const user = await this.authRepository.findOrCreateBySaml(email, name);

    if (user.status === 'INACTIVE') {
      throw new UnauthorizedException(
        'Sua conta não está ativa. Entre em contato com o administrador.',
      );
    }

    const payload = { sub: user.id, email: user.email, role: user.role };

    // Refresh primeiro: o access token carrega o `sid` derivado dele (ver session.ts).
    const refreshToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: '7d',
      jwtid: randomUUID(),
    });
    const refreshTokenHash = hashRefreshToken(refreshToken);
    const sid = sessionIdFromRefreshHash(refreshTokenHash);
    const accessToken = this.jwtService.sign({ ...payload, sid });

    await this.authRepository.saveRefreshTokenHash(user.id, refreshTokenHash);

    this.auditRepository
      .create({
        userId: user.id,
        action: 'Login SAML',
        module: 'auth',
        details: `Login SSO de ${email}`,
        ipAddress: origem.ipAddress,
        userAgent: origem.userAgent,
        sessionId: sid,
      })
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

  private extractEmail(profile: any): string {
    return (
      profile?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] ||
      profile?.email ||
      profile?.nameID ||
      ''
    );
  }

  private validateEmail(candidate: string): string | null {
    if (!candidate) return null;
    const normalized = candidate.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(normalized)) return null;
    return normalized;
  }

  private extractName(profile: any): string {
    return (
      profile?.['http://schemas.microsoft.com/identity/claims/displayname'] ||
      profile?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ||
      profile?.displayName ||
      profile?.name ||
      ''
    );
  }
}
