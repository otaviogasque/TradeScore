import { Controller, Get, Post, Put, Param, Body, Query, UseGuards } from '@nestjs/common';
import { CreateDebtorUseCase } from '../application/create-debtor.use-case';
import { ListDebtorsUseCase } from '../application/list-debtors.use-case';
import { GetDebtorUseCase } from '../application/get-debtor.use-case';
import { UpdateDebtorUseCase } from '../application/update-debtor.use-case';
import { CreateDebtorDto, UpdateDebtorDto } from './debtors.dto';
import { JwtAuthGuard } from '../../auth/presentation/auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('debtors')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DebtorsController {
    constructor(
        private readonly createUseCase: CreateDebtorUseCase,
        private readonly listUseCase: ListDebtorsUseCase,
        private readonly getUseCase: GetDebtorUseCase,
        private readonly updateUseCase: UpdateDebtorUseCase,
    ) { }

    @Get()
    @Roles('admin', 'gestor', 'operador')
    findAll(
        @Query('status') status?: string,
        @Query('search') search?: string,
    ) {
        return this.listUseCase.execute({ status, search });
    }

    @Get(':id')
    @Roles('admin', 'gestor', 'operador')
    findOne(@Param('id') id: string) {
        return this.getUseCase.execute(id);
    }

    @Post()
    @Roles('admin', 'gestor')
    create(@Body() dto: CreateDebtorDto) {
        return this.createUseCase.execute(dto);
    }

    @Put(':id')
    @Roles('admin', 'gestor')
    update(@Param('id') id: string, @Body() dto: UpdateDebtorDto) {
        return this.updateUseCase.execute(id, dto);
    }
}