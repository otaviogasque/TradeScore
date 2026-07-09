import { BadRequestException, Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateFinancialTitleUseCase } from '../application/create-financial-title.use-case';
import { GetFinancialTitleUseCase } from '../application/get-financial-title.use-case';
import { ListFinancialTitlesByCustomerUseCase } from '../application/list-financial-titles-by-customer.use-case';
import { ListInstallmentsByTitleUseCase } from '../application/list-installments-by-title.use-case';
import { CreateFinancialTitleDto } from './create-financial-title.dto';

@Controller('financial-titles')
export class FinancialTitlesController {
  constructor(
    private readonly createFinancialTitleUseCase: CreateFinancialTitleUseCase,
    private readonly getFinancialTitleUseCase: GetFinancialTitleUseCase,
    private readonly listFinancialTitlesByCustomerUseCase: ListFinancialTitlesByCustomerUseCase,
    private readonly listInstallmentsByTitleUseCase: ListInstallmentsByTitleUseCase,
  ) {}

  @Get()
  list(@Query('customerId') customerId?: string) {
    if (!customerId) {
      throw new BadRequestException('customerId é obrigatório');
    }
    return this.listFinancialTitlesByCustomerUseCase.execute(customerId);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.getFinancialTitleUseCase.execute(id);
  }

  @Get(':id/installments')
  listInstallments(@Param('id') id: string) {
    return this.listInstallmentsByTitleUseCase.execute(id);
  }

  @Post()
  @Roles('ADMIN', 'DEV', 'MANAGER')
  create(@Body() dto: CreateFinancialTitleDto) {
    return this.createFinancialTitleUseCase.execute(dto);
  }
}
