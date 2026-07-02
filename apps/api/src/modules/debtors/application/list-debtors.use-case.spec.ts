import { ListDebtorsUseCase } from './list-debtors.use-case';
import { DebtorsRepository } from '../infra/debtors.repository';

const makeDebtor = (id: string) => ({
  id,
  name: `Devedor ${id}`,
  cpfCnpj: '123.456.789-00',
  email: `${id}@example.com`,
  phone: null,
  ddi: null,
  status: 'ACTIVE',
  originalDebt: '1000.00',
  department: null,
  createdById: 'usr-001',
  createdBy: { id: 'usr-001', name: 'Operador' },
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
});

const mockRepo: Partial<DebtorsRepository> = {
  findAll: jest.fn(),
};

describe('ListDebtorsUseCase', () => {
  let useCase: ListDebtorsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListDebtorsUseCase(mockRepo as DebtorsRepository);
  });

  // ─── Estrutura da resposta paginada ─────────────────────────────────────────

  it('retorna envelope paginado com data, total, page, limit e totalPages', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({
      data: [makeDebtor('d-001'), makeDebtor('d-002')],
      total: 50,
    });

    const result = await useCase.execute(undefined, undefined, undefined, 1, 25);

    expect(result.data).toHaveLength(2);
    expect(result.total).toBe(50);
    expect(result.page).toBe(1);
    expect(result.limit).toBe(25);
    expect(result.totalPages).toBe(2);
  });

  it('calcula totalPages corretamente para resultado exato', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({ data: [], total: 100 });
    const result = await useCase.execute(undefined, undefined, undefined, 1, 25);
    expect(result.totalPages).toBe(4);
  });

  it('calcula totalPages arredondado para cima quando há resto', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({ data: [], total: 26 });
    const result = await useCase.execute(undefined, undefined, undefined, 1, 25);
    expect(result.totalPages).toBe(2);
  });

  // ─── Repasse de parâmetros ao repositório ───────────────────────────────────

  it('repassa status, search e createdById ao repositório', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({ data: [], total: 0 });

    await useCase.execute('ativo', 'João', 'usr-001', 2, 10);

    expect(mockRepo.findAll).toHaveBeenCalledWith('ativo', 'João', 'usr-001', 2, 10);
  });

  it('usa defaults page=1 e limit=25 quando não fornecidos', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({ data: [], total: 0 });

    await useCase.execute();

    expect(mockRepo.findAll).toHaveBeenCalledWith(undefined, undefined, undefined, 1, 25);
  });

  // ─── Scoping de OPERATOR via createdById ────────────────────────────────────

  it('passa createdById ao repositório quando fornecido (escopo OPERATOR)', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({ data: [], total: 0 });

    await useCase.execute(undefined, undefined, 'usr-operator-001', 1, 25);

    expect(mockRepo.findAll).toHaveBeenCalledWith(undefined, undefined, 'usr-operator-001', 1, 25);
  });

  it('não filtra por createdById quando undefined (MANAGER/ADMIN vê tudo)', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({ data: [], total: 0 });

    await useCase.execute(undefined, undefined, undefined, 1, 25);

    expect(mockRepo.findAll).toHaveBeenCalledWith(undefined, undefined, undefined, 1, 25);
  });
});
