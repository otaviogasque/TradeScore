import { Injectable } from '@nestjs/common';
import { AuditRepository } from '../infra/audit.repository';
import { CreateAuditDto } from '../presentation/audit.dto';

@Injectable()
export class CreateAuditUseCase {
    constructor(private readonly auditRepository: AuditRepository) { }

    async execute(dto: CreateAuditDto) {
        return this.auditRepository.create(dto);
    }
}