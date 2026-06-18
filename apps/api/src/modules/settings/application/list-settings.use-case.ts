import { Injectable } from '@nestjs/common';
import { SettingsRepository } from '../infra/settings.repository';
import { toSettingsMap } from '../domain/settings.entity';

@Injectable()
export class ListSettingsUseCase {
  constructor(private readonly settingsRepository: SettingsRepository) {}

  async execute() {
    const settings = await this.settingsRepository.findAll();
    return toSettingsMap(settings);
  }
}
