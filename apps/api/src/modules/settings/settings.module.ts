import { Module } from '@nestjs/common';
import { SettingsController } from './presentation/settings.controller';
import { ListSettingsUseCase } from './application/list-settings.use-case';
import { UpsertSettingUseCase } from './application/upsert-setting.use-case';
import { SettingsRepository } from './infra/settings.repository';

@Module({
  controllers: [SettingsController],
  providers: [ListSettingsUseCase, UpsertSettingUseCase, SettingsRepository],
  exports: [SettingsRepository],
})
export class SettingsModule {}
