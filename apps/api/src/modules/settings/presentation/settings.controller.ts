import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { ListSettingsUseCase } from '../application/list-settings.use-case';
import { UpsertSettingUseCase } from '../application/upsert-setting.use-case';
import { UpsertSettingDto } from './upsert-setting.dto';
import { BulkUpsertSettingsDto } from './bulk-upsert-settings.dto';
import { resolveMaxDiscountPercent, resolveMaxProposedPercent } from '../../negotiations/domain/discount-approval-config';

@UseGuards(JwtAuthGuard)
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly listSettingsUseCase: ListSettingsUseCase,
    private readonly upsertSettingUseCase: UpsertSettingUseCase,
  ) {}

  // Configurações completas — CNPJ, contatos, teto de desconto, juros e multa —
  // só para quem as administra. Até 02/10/2026 a leitura era aberta a qualquer
  // usuário autenticado, operador incluído, e só a escrita tinha papel (VULN-008).
  @Get()
  @Roles('ADMIN', 'DEV', 'MANAGER')
  getAll() {
    return this.listSettingsUseCase.execute();
  }

  // O único dado das configurações que a operação usa: o teto de desconto sem
  // aprovação, para a tela de negociação avisar ANTES de salvar que o desconto
  // vai para a liderança. Não é segredo — a tela já mostra "acima de X% exige
  // aprovação" —, e a regra real é aplicada no servidor (CreateNegotiationsUseCase)
  // com a mesma função, então o número exibido e o aplicado não divergem.
  @Get('discount-limit')
  async getDiscountLimit() {
    // maxProposedPercent: teto do valor proposto sobre a dívida, para a tela
    // avisar antes de salvar (07/12/2026).
    const settings = await this.listSettingsUseCase.execute();
    return {
      maxDiscountPercent: resolveMaxDiscountPercent(settings),
      maxProposedPercent: resolveMaxProposedPercent(settings),
    };
  }

  @Put(':key')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  upsert(@Param('key') key: string, @Body() dto: UpsertSettingDto) {
    return this.upsertSettingUseCase.execute(key, dto.value);
  }

  @Put()
  @Roles('ADMIN', 'DEV', 'MANAGER')
  bulkUpsert(@Body() dto: BulkUpsertSettingsDto) {
    return this.upsertSettingUseCase.executeBulk(dto.settings);
  }
}
