import { Injectable } from '@nestjs/common';
import { AuthRepository } from '../infra/auth.repository';
import { AuditRepository } from '../../audit/infra/audit.repository';
import { TokenDenylistService } from '../../../shared/guards/token-denylist.service';

@Injectable()
export class LogoutUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly auditRepository: AuditRepository,
    private readonly denylistService: TokenDenylistService,
  ) {}

  async execute(userId: string, accessToken?: string): Promise<void> {
    if (accessToken) {
      try {
        const payload = JSON.parse(
          Buffer.from(accessToken.split('.')[1], 'base64url').toString('utf8'),
        );
        const tokenId = payload.jti ?? `${payload.sub}:${payload.iat}`;
        const expiresAt = payload.exp ? payload.exp * 1000 : undefined;
        this.denylistService.add(tokenId, expiresAt);
      } catch {
        // token malformado — ignora, segue com revogação do refresh
      }
    }
    await this.authRepository.saveRefreshTokenHash(userId, null);
    this.auditRepository
      .create({ userId, action: 'Logout', module: 'auth', details: 'Logout realizado' })
      .catch(() => {});
  }
}
