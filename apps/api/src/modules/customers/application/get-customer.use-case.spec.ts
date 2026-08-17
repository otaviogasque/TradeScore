import { NotFoundException } from '@nestjs/common';
import { GetCustomerUseCase } from './get-customer.use-case';
import { CustomersRepository } from '../infra/customers.repository';
import { SettingsRepository } from '../../settings/infra/settings.repository';

describe('GetCustomerUseCase', () => {
  let customersRepository: Partial<CustomersRepository>;
  let settingsRepository: Partial<SettingsRepository>;
  let useCase: GetCustomerUseCase;

  const baseCustomer = { id: 'cst-1', name: 'Fulano', financialTitles: [] };

  beforeEach(() => {
    customersRepository = {
      findByIdScoped: jest.fn(),
      findLastChargeAt: jest.fn().mockResolvedValue(null),
    };
    settingsRepository = { findAll: jest.fn().mockResolvedValue([]) };
    useCase = new GetCustomerUseCase(
      customersRepository as CustomersRepository,
      settingsRepository as SettingsRepository,
    );
  });

  it('lança NotFoundException quando o cliente não existe/não é visível', async () => {
    (customersRepository.findByIdScoped as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('cst-1')).rejects.toThrow(NotFoundException);
  });

  it('busca sem escopo quando nenhum createdById é passado (ADMIN/DEV/MANAGER)', async () => {
    (customersRepository.findByIdScoped as jest.Mock).mockResolvedValue(baseCustomer);

    const result = await useCase.execute('cst-1');

    expect(customersRepository.findByIdScoped).toHaveBeenCalledWith('cst-1', undefined);
    expect(result.id).toBe('cst-1');
  });

  it('repassa o createdById do OPERATOR ao repositório (IDOR fechado na camada de dados)', async () => {
    (customersRepository.findByIdScoped as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('cst-1', 'usr-1')).rejects.toThrow(NotFoundException);
    expect(customersRepository.findByIdScoped).toHaveBeenCalledWith('cst-1', 'usr-1');
  });

  it('expõe lastChargeAt (campo "Data Última Cobrança" do perfil)', async () => {
    const emitidaEm = new Date('2026-08-10T12:00:00.000Z');
    (customersRepository.findByIdScoped as jest.Mock).mockResolvedValue(baseCustomer);
    (customersRepository.findLastChargeAt as jest.Mock).mockResolvedValue(emitidaEm);

    const result = await useCase.execute('cst-1');

    expect(result.lastChargeAt).toEqual(emitidaEm);
  });

  it('devolve lastChargeAt nulo para cliente que nunca foi cobrado', async () => {
    (customersRepository.findByIdScoped as jest.Mock).mockResolvedValue(baseCustomer);

    const result = await useCase.execute('cst-1');

    expect(result.lastChargeAt).toBeNull();
  });
});
