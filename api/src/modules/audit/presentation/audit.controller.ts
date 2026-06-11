import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { CreateAuditUseCase } from '../application/create-audit.use-case';
import { ListAuditUseCase } from '../application/list-audit.use-case';
import { CreateAuditDto } from './audit.dto';
import { JwtAuthGuard } from '../../auth/presentation/auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AuditController {
    constructor(
        private readonly createUseCase: CreateAuditUseCase,
        private readonly listUseCase: ListAuditUseCase,
    ) { }

    @Get()
    @Roles('admin', 'gestor')
    findAll(
        @Query('userId') userId?: string,
        @Query('module') module?: string,
    ) {
        return this.listUseCase.execute({ userId, module });
    }

    @Post()
    @Roles('admin', 'gestor', 'operador')
    create(@Body() dto: CreateAuditDto) {
        return this.createUseCase.execute(dto);
    }
}