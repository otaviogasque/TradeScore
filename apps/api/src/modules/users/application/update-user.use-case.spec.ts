import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UpdateUserUseCase } from './update-user.use-case';
import { UsersRepository } from '../infra/users.repository';
import { RhUserLookupService } from '../../auth/infra/rh-user-lookup.service';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

const mockExisting = {
  id: 'usr-001',
  name: 'Carlos',
  email: 'carlos@test.com',
  role: 'OPERATOR',
  status: 'ACTIVE',
  department: 'Vendas',
  phone: null,
  ddi: null,
  passwordHash: 'old_hash',
  refreshTokenHash: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockUpdated = { ...mockExisting, name: 'Carlos Atualizado', role: 'MANAGER' };

const mockRepo: Partial<UsersRepository> = {
  findById: jest.fn(),
  update: jest.fn().mockResolvedValue(mockUpdated),
};

const mockSpotLookup: Partial<RhUserLookupService> = {
  lookup: jest.fn().mockResolvedValue({ found: false, reason: 'not_found' }),
};

const DEV_REQUESTER = { id: 'usr-999', role: 'DEV' };
const ADMIN_REQUESTER = { id: 'usr-999', role: 'ADMIN' };

describe('UpdateUserUseCase', () => {
  let useCase: UpdateUserUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new UpdateUserUseCase(mockRepo as UsersRepository, mockSpotLookup as RhUserLookupService, new TtlCacheService());
    (mockRepo.findById as jest.Mock).mockResolvedValue(mockExisting);
    (mockSpotLookup.lookup as jest.Mock).mockResolvedValue({ found: false, reason: 'not_found' });
  });

  it('DEV atualiza usuário e retorna resposta sem dados sensíveis', async () => {
    const result = await useCase.execute('usr-001', { name: 'Carlos Atualizado', role: 'gestor' }, DEV_REQUESTER);

    expect(result.name).toBe('Carlos Atualizado');
    expect(result.role).toBe('gestor');
    expect('passwordHash' in result).toBe(false);
  });

  it('ADMIN atualiza usuário normalmente (tem o mesmo acesso que DEV)', async () => {
    await useCase.execute('usr-001', { name: 'Carlos Atualizado' }, ADMIN_REQUESTER);

    expect(mockRepo.update).toHaveBeenCalledWith('usr-001', expect.objectContaining({ name: 'Carlos Atualizado' }));
  });

  it('ADMIN não promove ninguém a DEV — nem a si mesmo', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({ ...mockExisting, role: 'ADMIN' });

    await expect(useCase.execute('usr-999', { role: 'dev' }, ADMIN_REQUESTER)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('ADMIN edita quem já é DEV mesmo com o formulário reenviando role "dev"', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({ ...mockExisting, role: 'DEV' });

    await useCase.execute('usr-001', { role: 'dev', name: 'Novo Nome' }, ADMIN_REQUESTER);

    expect(mockRepo.update).toHaveBeenCalledWith('usr-001', expect.objectContaining({ name: 'Novo Nome' }));
  });

  it('DEV promove outro usuário a DEV', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({ ...mockExisting, role: 'OPERATOR' });

    await useCase.execute('usr-001', { role: 'dev' }, DEV_REQUESTER);

    expect(mockRepo.update).toHaveBeenCalledWith('usr-001', expect.objectContaining({ role: 'DEV' }));
  });

  it('lança NotFoundException quando usuário não existe', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('usr-999', { name: 'X' }, DEV_REQUESTER)).rejects.toThrow(NotFoundException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('converte role frontend para Prisma quando fornecido', async () => {
    await useCase.execute('usr-001', { role: 'gestor' }, DEV_REQUESTER);

    expect(mockRepo.update).toHaveBeenCalledWith(
      'usr-001',
      expect.objectContaining({ role: 'MANAGER' }),
    );
  });

  it('não inclui campos ausentes no objeto de atualização', async () => {
    await useCase.execute('usr-001', { name: 'Apenas Nome' }, DEV_REQUESTER);

    const call = (mockRepo.update as jest.Mock).mock.calls[0][1];
    expect(call.role).toBeUndefined();
    expect(call.email).toBeUndefined();
  });

  it('nega por padrão (deny-by-default) se requester não for informado', async () => {
    await expect(useCase.execute('usr-001', { role: 'dev' })).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('lança ForbiddenException se um MANAGER tentar editar outro usuário (agora é view-only)', async () => {
    await expect(
      useCase.execute('usr-001', { role: 'dev' }, { id: 'usr-999', role: 'MANAGER' }),
    ).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
    expect(mockSpotLookup.lookup).not.toHaveBeenCalled();
  });

  it('lança ForbiddenException se um MANAGER tentar editar a PRÓPRIA conta (campo diferente de role)', async () => {
    await expect(
      useCase.execute('usr-001', { name: 'Novo Nome' }, { id: 'usr-001', role: 'MANAGER' }),
    ).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('permite alguém do setor TEI trocar o PRÓPRIO papel mesmo sem ser DEV/ADMIN', async () => {
    // Setor TEI é a fonte de verdade — mesmo com cargo local "MANAGER" (ex.:
    // testando outro perfil), a pessoa pode sempre voltar a trocar o papel.
    (mockSpotLookup.lookup as jest.Mock).mockResolvedValue({
      found: true,
      user: { name: 'Carlos', role: 'DEV', status: 'ACTIVE', department: 'TEI' },
    });

    await useCase.execute('usr-001', { role: 'dev' }, { id: 'usr-001', role: 'MANAGER' });

    expect(mockSpotLookup.lookup).toHaveBeenCalledWith('carlos@test.com');
    expect(mockRepo.update).toHaveBeenCalledWith(
      'usr-001',
      expect.objectContaining({ role: 'DEV' }),
    );
  });

  it('na exceção TEI, ignora os demais campos reenviados junto (form sempre manda tudo) — só o papel é aplicado', async () => {
    // O formulário sempre reenvia department/ddi/phone/isActive com o valor
    // atual da tela — não pode reprovar a troca de papel só por isso, mas
    // também não pode deixar nenhum desses campos ir para o update.
    (mockSpotLookup.lookup as jest.Mock).mockResolvedValue({
      found: true,
      user: { name: 'Carlos', role: 'DEV', status: 'ACTIVE', department: 'TEI' },
    });

    await useCase.execute(
      'usr-001',
      { role: 'dev', name: 'Carlos', department: 'TEI', ddi: '+55', phone: '', isActive: true },
      { id: 'usr-001', role: 'MANAGER' },
    );

    expect(mockRepo.update).toHaveBeenCalledWith('usr-001', { role: 'DEV' });
  });

  it('BLOQUEIA um TEI desativado de reativar a própria conta colando isActive:true junto da troca de papel (fecha o bypass)', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({ ...mockExisting, status: 'INACTIVE' });
    (mockSpotLookup.lookup as jest.Mock).mockResolvedValue({
      found: true,
      user: { name: 'Carlos', role: 'DEV', status: 'ACTIVE', department: 'TEI' },
    });

    await useCase.execute(
      'usr-001',
      { role: 'dev', isActive: true },
      { id: 'usr-001', role: 'MANAGER' },
    );

    const dataSent = (mockRepo.update as jest.Mock).mock.calls[0][1];
    expect(dataSent.status).toBeUndefined();
    expect(dataSent).toEqual({ role: 'DEV' });
  });

  it('nega troca de papel se o TradeSpot não confirma o setor TEI', async () => {
    (mockSpotLookup.lookup as jest.Mock).mockResolvedValue({
      found: true,
      user: { name: 'Carlos', role: 'OPERATOR', status: 'ACTIVE', department: 'Vendas' },
    });

    await expect(
      useCase.execute('usr-001', { role: 'dev' }, { id: 'usr-001', role: 'MANAGER' }),
    ).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('nega troca de papel se o Spot está indisponível (unavailable não confirma TEI)', async () => {
    (mockSpotLookup.lookup as jest.Mock).mockResolvedValue({ found: false, reason: 'unavailable' });

    await expect(
      useCase.execute('usr-001', { role: 'dev' }, { id: 'usr-001', role: 'MANAGER' }),
    ).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('nunca reconsulta o TradeSpot (nem permite) quando o alvo não é a própria conta', async () => {
    await expect(
      useCase.execute('usr-001', { role: 'dev' }, { id: 'usr-002', role: 'MANAGER' }),
    ).rejects.toThrow(ForbiddenException);
    expect(mockSpotLookup.lookup).not.toHaveBeenCalled();
    expect(mockRepo.update).not.toHaveBeenCalled();
  });
});
