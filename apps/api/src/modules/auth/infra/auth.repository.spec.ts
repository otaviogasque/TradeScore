import { AuthRepository } from './auth.repository';
import { SpotUserLookupService } from './spot-user-lookup.service';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('AuthRepository.findOrCreateBySaml', () => {
  let prisma: { user: { findUnique: jest.Mock; update: jest.Mock; create: jest.Mock } };
  let spotUserLookupService: Partial<SpotUserLookupService>;
  let repository: AuthRepository;

  const existingActiveUser = {
    id: 'usr-1',
    email: 'fulano@tradestars.com.br',
    status: 'ACTIVE',
    role: 'OPERATOR',
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn().mockImplementation(({ data }) => ({ ...existingActiveUser, ...data })),
        create: jest.fn().mockImplementation(({ data }) => ({ id: 'usr-novo', ...data })),
      },
    };
    spotUserLookupService = { lookup: jest.fn() };
    repository = new AuthRepository(prisma as unknown as PrismaService, spotUserLookupService as SpotUserLookupService);
  });

  it('found: atualiza o espelho local com os dados do Spot (usuário já existente)', async () => {
    prisma.user.findUnique.mockResolvedValue(existingActiveUser);
    (spotUserLookupService.lookup as jest.Mock).mockResolvedValue({
      found: true,
      user: { name: 'Fulano', role: 'MANAGER', status: 'ACTIVE', department: 'Cobrança' },
    });

    const result = await repository.findOrCreateBySaml('fulano@tradestars.com.br', 'Fulano');

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { email: 'fulano@tradestars.com.br' },
      data: { name: 'Fulano', role: 'MANAGER', status: 'ACTIVE', department: 'Cobrança' },
    });
    expect(result.status).toBe('ACTIVE');
  });

  it('not_found: DESATIVA o espelho local quando o Spot confirma que o e-mail não existe mais (fecha o fail-open)', async () => {
    prisma.user.findUnique.mockResolvedValue(existingActiveUser);
    (spotUserLookupService.lookup as jest.Mock).mockResolvedValue({ found: false, reason: 'not_found' });

    const result = await repository.findOrCreateBySaml('fulano@tradestars.com.br', 'Fulano');

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { email: 'fulano@tradestars.com.br' },
      data: { status: 'INACTIVE' },
    });
    expect(result.status).toBe('INACTIVE');
  });

  it('not_found: não regrava nada quando o usuário local já está INACTIVE (idempotente)', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...existingActiveUser, status: 'INACTIVE' });
    (spotUserLookupService.lookup as jest.Mock).mockResolvedValue({ found: false, reason: 'not_found' });

    await repository.findOrCreateBySaml('fulano@tradestars.com.br', 'Fulano');

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('not_found: cria como INACTIVE quando é a primeira vez (sem registro local)', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    (spotUserLookupService.lookup as jest.Mock).mockResolvedValue({ found: false, reason: 'not_found' });

    await repository.findOrCreateBySaml('novo@tradestars.com.br', 'Novo');

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: { email: 'novo@tradestars.com.br', name: 'Novo', passwordHash: '', role: 'OPERATOR', status: 'INACTIVE' },
    });
  });

  it('unavailable: MANTÉM o espelho local ACTIVE quando a consulta falha/config ausente (fail-open intencional só nesse caso)', async () => {
    prisma.user.findUnique.mockResolvedValue(existingActiveUser);
    (spotUserLookupService.lookup as jest.Mock).mockResolvedValue({ found: false, reason: 'unavailable' });

    const result = await repository.findOrCreateBySaml('fulano@tradestars.com.br', 'Fulano');

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(result).toEqual(existingActiveUser);
    expect(result.status).toBe('ACTIVE');
  });

  it('unavailable: cria como INACTIVE quando é a primeira vez e o Spot está indisponível', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    (spotUserLookupService.lookup as jest.Mock).mockResolvedValue({ found: false, reason: 'unavailable' });

    await repository.findOrCreateBySaml('novo@tradestars.com.br', 'Novo');

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: { email: 'novo@tradestars.com.br', name: 'Novo', passwordHash: '', role: 'OPERATOR', status: 'INACTIVE' },
    });
  });
});
