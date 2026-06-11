import { Controller, Get, Post, Put, Param, Body, Query, UseGuards } from '@nestjs/common';
import { CreatePaymentLinkUseCase } from '../application/create-payment-link.use-case';
import { ListPaymentLinksUseCase } from '../application/list-payment-links.use-case';
import { UpdatePaymentLinkUseCase } from '../application/update-payment-link.use-case';
import { CreatePaymentLinkDto, UpdatePaymentLinkDto } from './payments.dto';
import { JwtAuthGuard } from '../../auth/presentation/auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('payments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentsController {
    constructor(
        private readonly createUseCase: CreatePaymentLinkUseCase,
        private readonly listUseCase: ListPaymentLinksUseCase,
        private readonly updateUseCase: UpdatePaymentLinkUseCase,
    ) { }

    @Get()
    @Roles('admin', 'gestor', 'operador')
    findAll(
        @Query('debtorId') debtorId?: string,
        @Query('negotiationId') negotiationId?: string,
        @Query('status') status?: string,
    ) {
        return this.listUseCase.execute({ debtorId, negotiationId, status });
    }

    @Post()
    @Roles('admin', 'gestor', 'operador')
    create(@Body() dto: CreatePaymentLinkDto) {
        return this.createUseCase.execute(dto);
    }

    @Put(':id')
    @Roles('admin', 'gestor', 'operador')
    update(@Param('id') id: string, @Body() dto: UpdatePaymentLinkDto) {
        return this.updateUseCase.execute(id, dto);
    }
}