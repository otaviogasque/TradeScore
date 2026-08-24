import { BadRequestException, Injectable } from '@nestjs/common';
import { SettingsRepository } from '../infra/settings.repository';
import { toSettingsMap } from '../domain/settings.entity';
import { validateSettingValueForKey } from '../domain/settings-rules';

function assertValid(key: string, value: string) {
  const errors = validateSettingValueForKey(key, value);
  if (errors.length > 0) {
    throw new BadRequestException(errors.join('; '));
  }
}

@Injectable()
export class UpsertSettingUseCase {
  constructor(private readonly settingsRepository: SettingsRepository) {}

  async execute(key: string, value: string) {
    assertValid(key, value);
    return this.settingsRepository.upsert(key, value);
  }

  async executeBulk(data: Record<string, string>) {
    Object.entries(data).forEach(([key, value]) => assertValid(key, value));
    const results = await Promise.all(
      Object.entries(data).map(([key, value]) => this.settingsRepository.upsert(key, value)),
    );
    return toSettingsMap(results);
  }
}
