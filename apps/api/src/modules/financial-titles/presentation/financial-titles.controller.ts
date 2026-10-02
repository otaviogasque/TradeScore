import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CustomersRepository } from '../../customers/infra/customers.repository';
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
    private readonly customersRepository: CustomersRepository,
  ) {}

  /**
   * Operador só lê dívida de cliente que ele enxerga na lista de clientes — os
   * que cadastrou, com quem negocia e a carteira livre (ver
   * CustomersRepository.buildWhere). Até 02/10/2026 estas três leituras não
   * filtravam nada: com o id do cliente ou do título, saíam as dívidas e parcelas
   * de cliente em negociação com OUTRO operador. 404, não 403, como no resto do
   * escopo de carteira: para o operador, o cliente alheio não existe.
   */
  private async assertClienteVisivel(customerId: string, user: { id: string; role: string }) {
    if (user.role !== 'OPERATOR') return;
    // Sem id não há o que checar — e não pode virar consulta: o Prisma ignora
    // campo `undefined` no where, e findByIdScoped(undefined) devolveria o
    // primeiro cliente visível em vez de nenhum.
    if (typeof customerId !== 'string' || !customerId) throw new NotFoundException('Cliente não encontrado');
    const visivel = await this.customersRepository.findByIdScoped(customerId, user.id);
    if (!visivel) throw new NotFoundException('Cliente não encontrado');
  }

  @Get()
  async list(@CurrentUser() user: { id: string; role: string }, @Query('customerId') customerId?: string) {
    if (!customerId) {
      throw new BadRequestException('customerId é obrigatório');
    }
    await this.assertClienteVisivel(customerId, user);
    return this.listFinancialTitlesByCustomerUseCase.execute(customerId);
  }

  // Precisa vir antes de @Get(':id') — senão "discarded" seria capturado como um id.
  @Get('discarded')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  listDiscarded(@Query('customerId') customerId?: string) {
    return this.listDiscardedFinancialTitlesUseCase.execute(customerId);
  }

  @Get(':id')
  async get(@Param('id') id: string, @CurrentUser() user: { id: string; role: string }) {
    const title = await this.getFinancialTitleUseCase.execute(id);
    await this.assertClienteVisivel(title.customerId, user);
    return title;
  }

  @Get(':id/installments')
  async listInstallments(@Param('id') id: string, @CurrentUser() user: { id: string; role: string }) {
    // O título diz de quem é a dívida (e dá 404 se não existir) antes do escopo.
    const title = await this.getFinancialTitleUseCase.execute(id);
    await this.assertClienteVisivel(title.customerId, user);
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
