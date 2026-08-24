import { NotFoundException } from '@nestjs/common';
import { SetCustomerBlacklistUseCase } from './set-customer-blacklist.use-case';
import { CustomersRepository } from '../infra/customers.repository';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

describe('SetCustomerBlacklistUseCase', () => {
  let customersRepository: Partial<CustomersRepository>;
  let settingsRepository: Partial<SettingsRepository>;
  let useCase: SetCustomerBlacklistUseCase;

  const semMarca = { id: 'cst-1', name: 'Fulano', blacklistedAt: null, financialTitles: [] };
  const comMarca = {
    ...semMarca,
    blacklistedAt: new Date('2026-08-01T10:00:00.000Z'),
    blacklistReason: 'falecimento confirmado',
    blacklistedById: 'usr-9',
  };

  beforeEach(() => {
    customersRepository = {
      findById: jest.fn(),
      update: jest.fn().mockImplementation((_id, data) => Promise.resolve({ ...semMarca, ...data })),
    };
    settingsRepository = { findAll: jest.fn().mockResolvedValue([]) };
    useCase = new SetCustomerBlacklistUseCase(
      customersRepository as CustomersRepository,
      settingsRepository as SettingsRepository,
    );
  });

  describe('add', () => {
    it('grava data, motivo e quem marcou', async () => {
      (customersRepository.findById as jest.Mock).mockResolvedValue(semMarca);

      await useCase.add('cst-1', 'ação judicial em curso', 'usr-7');

      const [, data] = (customersRepository.update as jest.Mock).mock.calls[0];
      expect(data.blacklistedAt).toBeInstanceOf(Date);
      expect(data.blacklistReason).toBe('ação judicial em curso');
      expect(data.blacklistedById).toBe('usr-7');
    });

    it('remove espaços das pontas do motivo', async () => {
      (customersRepository.findById as jest.Mock).mockResolvedValue(semMarca);

      await useCase.add('cst-1', '   falecimento   ', 'usr-7');

      const [, data] = (customersRepository.update as jest.Mock).mock.calls[0];
      expect(data.blacklistReason).toBe('falecimento');
    });

    it('recusa marcar de novo em vez de sobrescrever o motivo e o responsável originais', async () => {
      (customersRepository.findById as jest.Mock).mockResolvedValue(comMarca);

      await expect(useCase.add('cst-1', 'outro motivo', 'usr-7'))
        .rejects.toThrow(InvalidOperationException);
      expect(customersRepository.update).not.toHaveBeenCalled();
    });

    it('404 quando o cliente não existe', async () => {
      (customersRepository.findById as jest.Mock).mockResolvedValue(null);

      await expect(useCase.add('cst-x', 'motivo qualquer', 'usr-7'))
        .rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('limpa data, motivo e responsável juntos', async () => {
      (customersRepository.findById as jest.Mock).mockResolvedValue(comMarca);

      await useCase.remove('cst-1');

      const [, data] = (customersRepository.update as jest.Mock).mock.calls[0];
      expect(data).toEqual({ blacklistedAt: null, blacklistReason: null, blacklistedById: null });
    });

    it('recusa desmarcar quem não está na blacklist', async () => {
      (customersRepository.findById as jest.Mock).mockResolvedValue(semMarca);

      await expect(useCase.remove('cst-1')).rejects.toThrow(InvalidOperationException);
      expect(customersRepository.update).not.toHaveBeenCalled();
    });

    it('404 quando o cliente não existe', async () => {
      (customersRepository.findById as jest.Mock).mockResolvedValue(null);

      await expect(useCase.remove('cst-x')).rejects.toThrow(NotFoundException);
    });
  });
});
