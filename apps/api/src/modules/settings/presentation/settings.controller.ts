import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { ListSettingsUseCase } from '../application/list-settings.use-case';
import { UpsertSettingUseCase } from '../application/upsert-setting.use-case';
import { UpsertSettingDto } from './upsert-setting.dto';
import { BulkUpsertSettingsDto } from './bulk-upsert-settings.dto';

@UseGuards(JwtAuthGuard)
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly listSettingsUseCase: ListSettingsUseCase,
    private readonly upsertSettingUseCase: UpsertSettingUseCase,
  ) {}

  @Get()
  getAll() {
    return this.listSettingsUseCase.execute();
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
