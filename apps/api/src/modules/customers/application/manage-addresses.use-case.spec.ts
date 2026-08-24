import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ManageAddressesUseCase } from './manage-addresses.use-case';
import { AddressesRepository } from '../infra/addresses.repository';

describe('ManageAddressesUseCase', () => {
  let repo: jest.Mocked<Partial<AddressesRepository>>;
  let useCase: ManageAddressesUseCase;

  beforeEach(() => {
    repo = {
      findByCustomer: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 'addr-1' }),
      update: jest.fn().mockResolvedValue({ id: 'addr-1' }),
      setPrimary: jest.fn().mockResolvedValue({ id: 'addr-1' }),
      softDelete: jest.fn().mockResolvedValue({ id: 'addr-1' }),
    };
    useCase = new ManageAddressesUseCase(repo as unknown as AddressesRepository);
  });

  it('lista os endereços do cliente', async () => {
    await useCase.list('cst-1');
    expect(repo.findByCustomer).toHaveBeenCalledWith('cst-1');
  });

  it('cria sem exigir consulta prévia', async () => {
    await useCase.create('cst-1', { city: 'Curitiba' });
    expect(repo.create).toHaveBeenCalledWith('cst-1', { city: 'Curitiba' });
  });

  // O id do endereço é global: a rota /customers/:id/addresses/:addressId parece
  // escopada, mas nada impede passar o id de um endereço de OUTRO cliente. Sem esta
  // checagem, editar/apagar/promover o endereço alheio funcionaria.
  describe('isolamento entre clientes', () => {
    it.each([
      ['update', () => useCase.update('cst-1', 'addr-9', { city: 'X' })],
      ['setPrimary', () => useCase.setPrimary('cst-1', 'addr-9')],
      ['remove', () => useCase.remove('cst-1', 'addr-9')],
    ])('%s recusa endereço de outro cliente com Forbidden', async (_op, run) => {
      repo.findById!.mockResolvedValue({ id: 'addr-9', customerId: 'cst-OUTRO' } as any);
      await expect(run()).rejects.toThrow(ForbiddenException);
      expect(repo.update).not.toHaveBeenCalled();
      expect(repo.setPrimary).not.toHaveBeenCalled();
      expect(repo.softDelete).not.toHaveBeenCalled();
    });

    it.each([
      ['update', () => useCase.update('cst-1', 'nope', { city: 'X' })],
      ['setPrimary', () => useCase.setPrimary('cst-1', 'nope')],
      ['remove', () => useCase.remove('cst-1', 'nope')],
    ])('%s devolve NotFound quando o endereço não existe', async (_op, run) => {
      repo.findById!.mockResolvedValue(null as any);
      await expect(run()).rejects.toThrow(NotFoundException);
    });

    it.each([
      ['update', async () => { await useCase.update('cst-1', 'addr-1', { city: 'X' }); expect(repo.update).toHaveBeenCalled(); }],
      ['setPrimary', async () => { await useCase.setPrimary('cst-1', 'addr-1'); expect(repo.setPrimary).toHaveBeenCalledWith('addr-1'); }],
      ['remove', async () => { await useCase.remove('cst-1', 'addr-1'); expect(repo.softDelete).toHaveBeenCalledWith('addr-1'); }],
    ])('%s prossegue quando o endereço é do próprio cliente', async (_op, run) => {
      repo.findById!.mockResolvedValue({ id: 'addr-1', customerId: 'cst-1' } as any);
      await run();
    });
  });
});
