import { ListAuditUseCase } from './list-audit.use-case';
import { AuditRepository } from '../infra/audit.repository';

const mockRepo: Partial<AuditRepository> = {
  findAll: jest.fn(),
};

describe('ListAuditUseCase', () => {
  let useCase: ListAuditUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListAuditUseCase(mockRepo as AuditRepository);
  });

  it('repassa filtros/página/limite ao repositório e mapeia userName pela relação', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({
      data: [{ id: 'l1', action: 'Criar', module: 'usuários', user: { id: 'u1', name: 'Ana' } }],
      total: 1,
    });

    const result = await useCase.execute({ modules: ['usuários'], search: 'ana' }, 2, 25);

    expect(mockRepo.findAll).toHaveBeenCalledWith({ modules: ['usuários'], search: 'ana' }, 2, 25);
    expect(result.data[0].userName).toBe('Ana');
    // toAuditResponse remove o objeto `user` cru
    expect(result.data[0].user).toBeUndefined();
  });

  it('calcula totalPages a partir de total/limit', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({ data: [], total: 130 });

    const result = await useCase.execute({}, 1, 25);

    expect(result.total).toBe(130);
    expect(result.totalPages).toBe(6);
  });

  it('totalPages nunca é 0 (mínimo 1 mesmo sem registros)', async () => {
    (mockRepo.findAll as jest.Mock).mockResolvedValue({ data: [], total: 0 });

    const result = await useCase.execute({}, 1, 25);

    expect(result.totalPages).toBe(1);
  });
});
