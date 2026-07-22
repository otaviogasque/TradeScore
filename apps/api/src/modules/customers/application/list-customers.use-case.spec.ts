import { ListCustomersUseCase } from './list-customers.use-case';
import { CustomersRepository } from '../infra/customers.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SettingsRepository } from '../../settings/infra/settings.repository';

const customer = (id: string) => ({
  id,
  name: `Cliente ${id}`,
  cpfCnpj: null,
  email: null,
  phone: null,
  ddi: null,
  address: null,
  city: null,
  state: null,
  zipCode: null,
  country: null,
  profession: null,
  tag: null,
  seller: null,
  notes: null,
  createdById: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
  gatewayCustomerId: null,
  createdBy: null,
  financialTitles: [],
});

const mockRepo: Partial<CustomersRepository> = {
  findAll: jest.fn(),
  findAllUnpaginated: jest.fn(),
  findAllLite: jest.fn(),
};

const mockSettingsRepo: Partial<SettingsRepository> = {
  findAll: jest.fn().mockResolvedValue([]),
};

describe('ListCustomersUseCase', () => {
  let useCase: ListCustomersUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    (mockSettingsRepo.findAll as jest.Mock).mockResolvedValue([]);
    useCase = new ListCustomersUseCase(
      mockRepo as CustomersRepository,
      mockSettingsRepo as SettingsRepository,
      new TtlCacheService(),
    );
  });

  it('pagina por padrão, repassando search/createdById/page/limit ao repositório', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({ data: [customer('c1')], total: 40 });

    const result = await useCase.execute('joao', 'usr-1', 2, 25);

    expect(mockRepo.findAll).toHaveBeenCalledWith('joao', 'usr-1', 2, 25);
    expect(mockRepo.findAllUnpaginated).not.toHaveBeenCalled();
    expect(result).toEqual({ data: [expect.objectContaining({ id: 'c1' })], total: 40, page: 2, limit: 25, totalPages: 2 });
  });

  it('quando all=true, busca a base inteira sem paginação e ignora page/limit no retorno', async () => {
    // 150 clientes — maior que o cap de paginação (25/100), provando que o
    // modo "all" não depende dele (era exatamente o bug: telas que precisam
    // da base inteira ficavam presas na primeira página).
    const allCustomers = Array.from({ length: 150 }, (_, i) => customer(`c${i}`));
    (mockRepo.findAllUnpaginated as jest.Mock).mockResolvedValue(allCustomers);

    const result = await useCase.execute(undefined, undefined, 1, 25, true);

    expect(mockRepo.findAllUnpaginated).toHaveBeenCalledWith(undefined, undefined);
    expect(mockRepo.findAll).not.toHaveBeenCalled();
    expect(result.data).toHaveLength(150);
    expect(result.total).toBe(150);
    expect(result.totalPages).toBe(1);
  });

  it('modo all repassa createdById (escopo OPERATOR)', async () => {
    (mockRepo.findAllUnpaginated as jest.Mock).mockResolvedValue([]);

    await useCase.execute(undefined, 'usr-operator-a', 1, 25, true);

    expect(mockRepo.findAllUnpaginated).toHaveBeenCalledWith(undefined, 'usr-operator-a');
  });

  it('modo all cacheia: uma segunda chamada com os mesmos parâmetros não repete a consulta pesada', async () => {
    (mockRepo.findAllUnpaginated as jest.Mock).mockResolvedValue([customer('c1')]);

    await useCase.execute('joao', 'usr-1', 1, 25, true);
    await useCase.execute('joao', 'usr-1', 1, 25, true);

    expect(mockRepo.findAllUnpaginated).toHaveBeenCalledTimes(1);
  });

  it('modo all+light usa a consulta leve (sem financeiro) em vez da pesada', async () => {
    const liteRows = [{ id: 'c1', name: 'Cliente c1', email: null, phone: null, cpfCnpj: null }];
    (mockRepo.findAllLite as jest.Mock).mockResolvedValue(liteRows);

    const result = await useCase.execute(undefined, undefined, 1, 25, true, true);

    expect(mockRepo.findAllLite).toHaveBeenCalledWith(undefined, undefined);
    expect(mockRepo.findAllUnpaginated).not.toHaveBeenCalled();
    expect(result).toEqual({ data: liteRows, total: 1, page: 1, limit: 1, totalPages: 1 });
  });

  it('modo all+light cacheia separado do all pesado', async () => {
    (mockRepo.findAllLite as jest.Mock).mockResolvedValue([customer('c1')]);

    await useCase.execute('joao', 'usr-1', 1, 25, true, true);
    await useCase.execute('joao', 'usr-1', 1, 25, true, true);

    expect(mockRepo.findAllLite).toHaveBeenCalledTimes(1);
  });
});
