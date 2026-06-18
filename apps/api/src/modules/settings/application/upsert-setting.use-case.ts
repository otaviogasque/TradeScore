import { Injectable } from '@nestjs/common';
import { SettingsRepository } from '../infra/settings.repository';
import { toSettingsMap } from '../domain/settings.entity';

@Injectable()
export class UpsertSettingUseCase {
  constructor(private readonly settingsRepository: SettingsRepository) {}

  async execute(key: string, value: string) {
    return this.settingsRepository.upsert(key, value);
  }

  async executeBulk(data: Record<string, string>) {
    const results = await Promise.all(
      Object.entries(data).map(([key, value]) => this.settingsRepository.upsert(key, value)),
    );
    return toSettingsMap(results);
  }
}
