import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ListReportsUseCase } from '../application/list-reports.use-case';
import { ReportsFilterDto } from './reports.dto';
import { JwtAuthGuard } from '../../auth/presentation/auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
    constructor(private readonly listUseCase: ListReportsUseCase) { }

    @Get()
    @Roles('admin', 'gestor')
    findAll(@Query() filters: ReportsFilterDto) {
        return this.listUseCase.execute(filters);
    }
}