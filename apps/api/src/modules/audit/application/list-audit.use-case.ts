import { Injectable } from '@nestjs/common';
import { AuditRepository, AuditListFilters } from '../infra/audit.repository';
import { toAuditResponse } from '../domain/audit.entity';

@Injectable()
export class ListAuditUseCase {
  constructor(private readonly auditRepository: AuditRepository) {}

  async execute(filters: AuditListFilters, page = 1, limit = 25) {
    const { data, total } = await this.auditRepository.findAll(filters, page, limit);
    return {
      data: data.map(toAuditResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }
}
