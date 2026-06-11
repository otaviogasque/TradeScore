import { Controller, Get, Post, Param, Body, Query, UseGuards } from '@nestjs/common';
import { CreateReceiptUseCase } from '../application/create-receipt.use-case';
import { ListReceiptsUseCase } from '../application/list-receipts.use-case';
import { GetReceiptUseCase } from '../application/get-receipt.use-case';
import { CreateReceiptDto } from './receipts.dto';
import { JwtAuthGuard } from '../../auth/presentation/auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('receipts')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReceiptsController {
    constructor(
        private readonly createUseCase: CreateReceiptUseCase,
        private readonly listUseCase: ListReceiptsUseCase,
        private readonly getUseCase: GetReceiptUseCase,
    ) { }

    @Get()
    @Roles('admin', 'gestor', 'operador')
    findAll(
        @Query('debtorId') debtorId?: string,
        @Query('negotiationId') negotiationId?: string,
    ) {
        return this.listUseCase.execute({ debtorId, negotiationId });
    }

    @Get(':id')
    @Roles('admin', 'gestor', 'operador')
    findOne(@Param('id') id: string) {
        return this.getUseCase.execute(id);
    }

    @Post()
    @Roles('admin', 'gestor', 'operador')
    create(@Body() dto: CreateReceiptDto) {
        return this.createUseCase.execute(dto);
    }
}