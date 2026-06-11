import { Module } from '@nestjs/common';
import { SettingsController } from './presentation/settings.controller';
import { GetSettingsUseCase } from './application/get-settings.use-case';
import { UpdateSettingsUseCase } from './application/update-settings.use-case';

@Module({
    controllers: [SettingsController],
    providers: [GetSettingsUseCase, UpdateSettingsUseCase],
})
export class SettingsModule { }