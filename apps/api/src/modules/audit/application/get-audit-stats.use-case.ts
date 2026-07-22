import { Injectable } from '@nestjs/common';
import { AuditRepository } from '../infra/audit.repository';

// Alimenta os cards e os dropdowns da tela de Auditoria sem baixar a lista
// inteira de logs (que cresce indefinidamente) — só contagens e os valores
// distintos de module/action.
@Injectable()
export class GetAuditStatsUseCase {
  constructor(private readonly auditRepository: AuditRepository) {}

  execute() {
    return this.auditRepository.stats();
  }
}
