import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ManageAddressesUseCase } from './manage-addresses.use-case';
import { AddressesRepository } from '../infra/addresses.repository';
import { CustomersRepository } from '../infra/customers.repository';

describe('ManageAddressesUseCase', () => {
  let repo: jest.Mocked<Partial<AddressesRepository>>;
  let customers: jest.Mocked<Partial<CustomersRepository>>;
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
    // Por padrao o cliente esta visivel — cada teste de escopo sobrescreve.
    customers = {
      findByIdScoped: jest.fn().mockResolvedValue({ id: 'cst-1' }),
      findByIdOwnedBy: jest.fn().mockResolvedValue({ id: 'cst-1' }),
    };
    useCase = new ManageAddressesUseCase(
      repo as unknown as AddressesRepository,
      customers as unknown as CustomersRepository,
    );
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

  /**
   * Regressão do IDOR medido em 22/09/2026: as 5 rotas de endereço eram as
   * únicas do controller sem escopo, e um operador gravou endereço num cliente
   * de outro operador recebendo 201.
   */
  describe('escopo do operador', () => {
    const semPosse = () => customers.findByIdOwnedBy!.mockResolvedValue(null as any);

    it.each([
      ['create', () => useCase.create('cst-LIVRE', { city: 'X' }, 'op-1')],
      ['update', () => useCase.update('cst-LIVRE', 'addr-1', { city: 'X' }, 'op-1')],
      ['setPrimary', () => useCase.setPrimary('cst-LIVRE', 'addr-1', 'op-1')],
      ['remove', () => useCase.remove('cst-LIVRE', 'addr-1', 'op-1')],
    ])('%s recusa cliente que o operador nao possui', async (_op, run) => {
      semPosse();
      repo.findById!.mockResolvedValue({ id: 'addr-1', customerId: 'cst-LIVRE' } as any);

      await expect(run()).rejects.toThrow(NotFoundException);

      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.update).not.toHaveBeenCalled();
      expect(repo.setPrimary).not.toHaveBeenCalled();
      expect(repo.softDelete).not.toHaveBeenCalled();
    });

    /**
     * O ponto que a primeira versao desta correcao errou, pego no teste ao vivo
     * em 22/09/2026: escrita usava `findByIdScoped`, que inclui a carteira livre
     * — os ~89 mil inadimplentes importados. O operador seguia podendo reescrever
     * o endereco de cobranca de quase toda a base.
     */
    it('escrita NAO aceita a carteira livre, so posse', async () => {
      await useCase.create('cst-1', { city: 'Curitiba' }, 'op-1');

      expect(customers.findByIdOwnedBy).toHaveBeenCalledWith('cst-1', 'op-1');
      expect(customers.findByIdScoped).not.toHaveBeenCalled();
    });

    it('leitura aceita a carteira livre — o operador precisa ver quem vai puxar', async () => {
      await useCase.list('cst-LIVRE', 'op-1');

      expect(customers.findByIdScoped).toHaveBeenCalledWith('cst-LIVRE', 'op-1');
      expect(customers.findByIdOwnedBy).not.toHaveBeenCalled();
      expect(repo.findByCustomer).toHaveBeenCalledWith('cst-LIVRE');
    });

    it('leitura recusa cliente fora ate da visibilidade', async () => {
      customers.findByIdScoped!.mockResolvedValue(null as any);

      await expect(useCase.list('cst-ALHEIO', 'op-1')).rejects.toThrow('Cliente não encontrado');
      expect(repo.findByCustomer).not.toHaveBeenCalled();
    });

    // ADMIN/DEV/MANAGER chegam com operatorId undefined e não podem pagar o
    // custo de uma consulta a mais por requisição.
    it('não consulta escopo quando quem chama não é operador', async () => {
      await useCase.create('cst-1', { city: 'Curitiba' });
      await useCase.list('cst-1');

      expect(customers.findByIdScoped).not.toHaveBeenCalled();
      expect(customers.findByIdOwnedBy).not.toHaveBeenCalled();
      expect(repo.create).toHaveBeenCalled();
    });
  });
});
