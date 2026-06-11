import { Controller, Get, Post, Put, Param, Body, Query, UseGuards } from '@nestjs/common';
import { CreateNegotiationUseCase } from '../application/create-negotiation.use-case';
import { ListNegotiationsUseCase } from '../application/list-negotiations.use-case';
import { GetNegotiationUseCase } from '../application/get-negotiation.use-case';
import { UpdateNegotiationUseCase } from '../application/update-negotiation.use-case';
import { CreateNegotiationDto, UpdateNegotiationDto } from './negotiations.dto';
import { JwtAuthGuard } from '../../auth/presentation/auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('negotiations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NegotiationsController {
    constructor(
        private readonly createUseCase: CreateNegotiationUseCase,
        private readonly listUseCase: ListNegotiationsUseCase,
        private readonly getUseCase: GetNegotiationUseCase,
        private readonly updateUseCase: UpdateNegotiationUseCase,
    ) { }

    @Get()
    @Roles('admin', 'gestor', 'operador')
    findAll(
        @Query('debtorId') debtorId?: string,
        @Query('status') status?: string,
    ) {
        return this.listUseCase.execute({ debtorId, status });
    }

    @Get(':id')
    @Roles('admin', 'gestor', 'operador')
    findOne(@Param('id') id: string) {
        return this.getUseCase.execute(id);
    }

    @Post()
    @Roles('admin', 'gestor', 'operador')
    create(@Body() dto: CreateNegotiationDto) {
        return this.createUseCase.execute(dto);
    }

    @Put(':id')
    @Roles('admin', 'gestor', 'operador')
    update(@Param('id') id: string, @Body() dto: UpdateNegotiationDto) {
        return this.updateUseCase.execute(id, dto);
    }
}