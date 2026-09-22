import { NotFoundException } from '@nestjs/common';
import { UpdateCustomerUseCase } from './update-customer.use-case';
import { CustomersRepository } from '../infra/customers.repository';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SharedCacheService } from '../../../shared/cache/shared-cache.service';

/**
 * O PUT foi aberto ao operador em 22/09/2026 (antes era MANAGER+, e quem
 * cadastrava o cliente nao conseguia corrigir o proprio erro de digitacao).
 *
 * O que estes testes seguram e a distincao entre os DOIS escopos: o operador
 * enxerga a carteira livre — os inadimplentes importados do BigQuery, sem
 * negociacao aberta de ninguem — mas nao pode EDITAR ela. Se alguem trocar
 * `findByIdOwnedBy` por `findByIdScoped` aqui, qualquer operador passa a editar
 * o CPF de quase toda a base, e o CPF e a chave que amarra o titulo financeiro.
 */
describe('UpdateCustomerUseCase', () => {
  let repo: jest.Mocked<Partial<CustomersRepository>>;
  let settings: Partial<SettingsRepository>;
  let useCase: UpdateCustomerUseCase;

  const CLIENTE = { id: 'cst-1', name: 'Maria' };

  beforeEach(() => {
    repo = {
      findById: jest.fn().mockResolvedValue(CLIENTE),
      findByIdOwnedBy: jest.fn().mockResolvedValue(CLIENTE),
      update: jest.fn().mockResolvedValue({ ...CLIENTE, name: 'Maria Corrigida' }),
    };
    settings = { findAll: jest.fn().mockResolvedValue([]) };
    useCase = new UpdateCustomerUseCase(
      repo as unknown as CustomersRepository,
      new TtlCacheService(),
      { invalidate: jest.fn().mockResolvedValue(undefined) } as unknown as SharedCacheService,
      settings as SettingsRepository,
    );
  });

  describe('operador', () => {
    it('edita cliente da propria carteira', async () => {
      await useCase.execute('cst-1', { name: 'Maria Corrigida' }, 'op-1');

      expect(repo.findByIdOwnedBy).toHaveBeenCalledWith('cst-1', 'op-1');
      expect(repo.update).toHaveBeenCalledWith('cst-1', { name: 'Maria Corrigida' });
    });

    it('recusa cliente que nao e dele, sem gravar', async () => {
      repo.findByIdOwnedBy!.mockResolvedValue(null as any);

      await expect(
        useCase.execute('cst-ALHEIO', { name: 'X' }, 'op-1'),
      ).rejects.toThrow(NotFoundException);

      expect(repo.update).not.toHaveBeenCalled();
    });

    // O ponto central: posse, nao visibilidade.
    it('nao usa o escopo de leitura, que incluiria a carteira livre', async () => {
      await useCase.execute('cst-1', { name: 'X' }, 'op-1');

      expect(repo.findByIdScoped).toBeUndefined();
      expect(repo.findById).not.toHaveBeenCalled();
    });
  });

  describe('gestor e acima', () => {
    it('edita qualquer cliente, sem passar pelo escopo de posse', async () => {
      await useCase.execute('cst-QUALQUER', { name: 'X' });

      expect(repo.findByIdOwnedBy).not.toHaveBeenCalled();
      expect(repo.findById).toHaveBeenCalledWith('cst-QUALQUER');
      expect(repo.update).toHaveBeenCalled();
    });

    it('devolve NotFound para cliente inexistente', async () => {
      repo.findById!.mockResolvedValue(null as any);

      await expect(useCase.execute('nope', { name: 'X' })).rejects.toThrow(NotFoundException);
      expect(repo.update).not.toHaveBeenCalled();
    });
  });
});
