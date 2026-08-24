import { BadRequestException } from '@nestjs/common';
import { UpsertSettingUseCase } from './upsert-setting.use-case';
import { SettingsRepository } from '../infra/settings.repository';

describe('UpsertSettingUseCase', () => {
  let settingsRepository: Partial<SettingsRepository>;
  let useCase: UpsertSettingUseCase;

  beforeEach(() => {
    settingsRepository = { upsert: jest.fn().mockResolvedValue({ key: 'k', value: 'v' }) };
    useCase = new UpsertSettingUseCase(settingsRepository as SettingsRepository);
  });

  it('grava um valor válido', async () => {
    await useCase.execute('max_discount_percent', '20');

    expect(settingsRepository.upsert).toHaveBeenCalledWith('max_discount_percent', '20');
  });

  it('bloqueia max_discount_percent fora da faixa 0-100', async () => {
    await expect(useCase.execute('max_discount_percent', '999')).rejects.toThrow(BadRequestException);
    expect(settingsRepository.upsert).not.toHaveBeenCalled();
  });

  it('bloqueia em bulk se qualquer chave violar a faixa, sem gravar nenhuma', async () => {
    await expect(
      useCase.executeBulk({ max_discount_percent: '15', late_payment_penalty_percent: '500' }),
    ).rejects.toThrow(BadRequestException);
    expect(settingsRepository.upsert).not.toHaveBeenCalled();
  });

  it('grava em bulk quando todas as chaves são válidas', async () => {
    await useCase.executeBulk({ max_discount_percent: '15', late_payment_penalty_percent: '2' });

    expect(settingsRepository.upsert).toHaveBeenCalledTimes(2);
  });
});
