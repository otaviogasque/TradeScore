import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateFinancialTitleUseCase } from '../application/create-financial-title.use-case';
import { GetFinancialTitleUseCase } from '../application/get-financial-title.use-case';
import { ListFinancialTitlesByCustomerUseCase } from '../application/list-financial-titles-by-customer.use-case';
import { ListInstallmentsByTitleUseCase } from '../application/list-installments-by-title.use-case';
import { UpdateFinancialTitleUseCase } from '../application/update-financial-title.use-case';
import { DeleteFinancialTitleUseCase } from '../application/delete-financial-title.use-case';
import { RestoreFinancialTitleUseCase } from '../application/restore-financial-title.use-case';
import { ListDiscardedFinancialTitlesUseCase } from '../application/list-discarded-financial-titles.use-case';
import { CreateFinancialTitleDto } from './create-financial-title.dto';
import { UpdateFinancialTitleDto } from './update-financial-title.dto';

@Controller('financial-titles')
export class FinancialTitlesController {
  constructor(
    private readonly createFinancialTitleUseCase: CreateFinancialTitleUseCase,
    private readonly getFinancialTitleUseCase: GetFinancialTitleUseCase,
    private readonly listFinancialTitlesByCustomerUseCase: ListFinancialTitlesByCustomerUseCase,
    private readonly listInstallmentsByTitleUseCase: ListInstallmentsByTitleUseCase,
    private readonly updateFinancialTitleUseCase: UpdateFinancialTitleUseCase,
    private readonly deleteFinancialTitleUseCase: DeleteFinancialTitleUseCase,
    private readonly restoreFinancialTitleUseCase: RestoreFinancialTitleUseCase,
    private readonly listDiscardedFinancialTitlesUseCase: ListDiscardedFinancialTitlesUseCase,
  ) {}

  @Get()
  list(@Query('customerId') customerId?: string) {
    if (!customerId) {
      throw new BadRequestException('customerId é obrigatório');
    }
    return this.listFinancialTitlesByCustomerUseCase.execute(customerId);
  }

  // Precisa vir antes de @Get(':id') — senão "discarded" seria capturado como um id.
  @Get('discarded')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  listDiscarded(@Query('customerId') customerId?: string) {
    return this.listDiscardedFinancialTitlesUseCase.execute(customerId);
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

  @Patch(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  update(@Param('id') id: string, @Body() dto: UpdateFinancialTitleDto) {
    return this.updateFinancialTitleUseCase.execute(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'DEV')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteFinancialTitleUseCase.execute(id);
  }

  @Post(':id/restore')
  @Roles('ADMIN', 'DEV')
  restore(@Param('id') id: string) {
    return this.restoreFinancialTitleUseCase.execute(id);
  }
}
