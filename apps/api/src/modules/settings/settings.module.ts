import { Module } from '@nestjs/common';
import { SettingsController } from './presentation/settings.controller';
import { CreateSettingsUseCase } from './application/create-settings.use-case';
import { SettingsRepository } from './infra/settings.repository';

@Module({
  controllers: [SettingsController],
  providers: [CreateSettingsUseCase, SettingsRepository],
  exports: [SettingsRepository],
})
export class SettingsModule {}
