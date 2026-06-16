import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateSettingsUseCase } from '../application/create-settings.use-case';
import { BulkUpsertSettingsDto, UpsertSettingDto } from './settings.dto';

@UseGuards(JwtAuthGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly createSettingsUseCase: CreateSettingsUseCase) {}

  @Get()
  @Roles('ADMIN', 'MANAGER')
  getAll() {
    return this.createSettingsUseCase.getAll();
  }

  @Put(':key')
  @Roles('ADMIN')
  upsert(@Param('key') key: string, @Body() dto: UpsertSettingDto) {
    return this.createSettingsUseCase.upsert(key, dto.value);
  }

  @Put()
  @Roles('ADMIN')
  bulkUpsert(@Body() dto: BulkUpsertSettingsDto) {
    return this.createSettingsUseCase.bulkUpsert(dto.settings);
  }
}
