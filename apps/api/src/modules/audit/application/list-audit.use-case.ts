import { Injectable } from '@nestjs/common';
import { AuditRepository } from '../infra/audit.repository';
import { toAuditResponse } from '../domain/audit.entity';

@Injectable()
export class ListAuditUseCase {
  constructor(private readonly auditRepository: AuditRepository) {}

  async execute(userId?: string, module?: string) {
    const logs = await this.auditRepository.findAll(userId, module);
    return logs.map(toAuditResponse);
  }
}
