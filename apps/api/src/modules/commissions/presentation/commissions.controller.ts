import { Body, Controller, Delete, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { GetCommissionsUseCase } from '../application/get-commissions.use-case';
import { ListCommissionRulesUseCase } from '../application/list-commission-rules.use-case';
import { UpsertCommissionRuleUseCase } from '../application/update-commission-rate.use-case';
import { ListPaymentMethodsInUseUseCase } from '../application/list-payment-methods-in-use.use-case';
import { UpsertCommissionRuleDto } from './update-commission-rate.dto';
import { CommissionConfigUseCase } from '../application/commission-config.use-case';
import { CommissionConfigDto } from './commission-config.dto';

@UseGuards(JwtAuthGuard)
@Controller('commissions')
export class CommissionsController {
  constructor(
    private readonly getCommissionsUseCase: GetCommissionsUseCase,
    private readonly listRulesUseCase: ListCommissionRulesUseCase,
    private readonly upsertRuleUseCase: UpsertCommissionRuleUseCase,
    private readonly listPaymentMethodsUseCase: ListPaymentMethodsInUseUseCase,
    private readonly configUseCase: CommissionConfigUseCase,
  ) {}

  @Get()
  list(
    @CurrentUser() user: { id: string; role: string },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('userId') userId?: string,
  ) {
    const effectiveUserId = user.role === 'OPERATOR' ? user.id : userId;
    return this.getCommissionsUseCase.execute(startDate, endDate, effectiveUserId);
  }

  // Faixas por tempo de atraso e split da dupla (ver commission-policy.ts).
  // Mesma restrição das regras: é estrutura de remuneração (VULN-008).
  @Get('config')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  getConfig() {
    return this.configUseCase.get();
  }

  @Put('config')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  saveConfig(@Body() dto: CommissionConfigDto) {
    return this.configUseCase.save(dto);
  }

  // Percentual de comissão por forma de pagamento: estrutura de remuneração, para
  // quem a define. A tela só mostra as regras a gestor/admin/dev, mas a API
  // respondia a qualquer autenticado (VULN-008, 02/10/2026).
  @Get('rules')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  listRules() {
    return this.listRulesUseCase.execute();
  }

  // Formas de pagamento existentes nos titulos — alimenta o select do cadastro de
  // regra, e só ele: quem não cadastra regra não precisa da lista.
  @Get('rules/payment-methods')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  listPaymentMethods() {
    return this.listPaymentMethodsUseCase.execute();
  }

  @Put('rules')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  upsertRule(@Body() dto: UpsertCommissionRuleDto) {
    return this.upsertRuleUseCase.execute(dto.paymentMethod, dto.percentage);
  }
}
