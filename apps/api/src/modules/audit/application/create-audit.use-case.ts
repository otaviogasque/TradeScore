import { Injectable } from '@nestjs/common';
import { AuditRepository } from '../infra/audit.repository';
import { CreateAuditDto } from '../presentation/create-audit.dto';
import { toAuditResponse } from '../domain/audit.entity';

@Injectable()
export class CreateAuditUseCase {
  constructor(private readonly auditRepository: AuditRepository) {}

  async execute(dto: CreateAuditDto, userId: string) {
    const log = await this.auditRepository.create({
      userId,
      action: dto.action,
      module: dto.module,
      entityId: dto.entityId,
      details: dto.details,
    });
    return toAuditResponse(log);
  }
}
