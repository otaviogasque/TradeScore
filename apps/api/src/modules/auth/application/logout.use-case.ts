import { Injectable } from '@nestjs/common';
import { AuthRepository } from '../infra/auth.repository';
import { AuditRepository } from '../../audit/infra/audit.repository';

@Injectable()
export class LogoutUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(userId: string): Promise<void> {
    await this.authRepository.saveRefreshTokenHash(userId, null);
    this.auditRepository
      .create({ userId, action: 'Logout', module: 'auth', details: 'Logout realizado' })
      .catch(() => {});
  }
}
