import { Module } from '@nestjs/common';
import { AuditController } from './presentation/audit.controller';
import { CreateAuditUseCase } from './application/create-audit.use-case';
import { ListAuditUseCase } from './application/list-audit.use-case';
import { AuditRepository } from './infra/audit.repository';

@Module({
    controllers: [AuditController],
    providers: [
        CreateAuditUseCase,
        ListAuditUseCase,
        AuditRepository,
    ],
    exports: [AuditRepository],
})
export class AuditModule { }