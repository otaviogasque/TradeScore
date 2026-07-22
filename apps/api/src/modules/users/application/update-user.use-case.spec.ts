import { ForbiddenException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UpdateUserUseCase } from './update-user.use-case';
import { UsersRepository } from '../infra/users.repository';
import { SpotUserLookupService } from '../../auth/infra/spot-user-lookup.service';

const mockExisting = {
  id: 'usr-001',
  name: 'Carlos',
  email: 'carlos@test.com',
  role: 'OPERATOR',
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

const mockSpotLookup: Partial<SpotUserLookupService> = {
  lookup: jest.fn().mockResolvedValue(null),
};

describe('UpdateUserUseCase', () => {
  let useCase: UpdateUserUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new UpdateUserUseCase(mockRepo as UsersRepository, mockSpotLookup as SpotUserLookupService);
    (mockRepo.findById as jest.Mock).mockResolvedValue(mockExisting);
    (mockSpotLookup.lookup as jest.Mock).mockResolvedValue(null);
  });

  it('atualiza usuário e retorna resposta sem dados sensíveis', async () => {
    const result = await useCase.execute('usr-001', { name: 'Carlos Atualizado', role: 'gestor' });

    expect(result.name).toBe('Carlos Atualizado');
    expect(result.role).toBe('gestor');
    expect('passwordHash' in result).toBe(false);
  });

  it('lança NotFoundException quando usuário não existe', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('usr-999', { name: 'X' })).rejects.toThrow(NotFoundException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('converte role frontend para Prisma quando fornecido', async () => {
    await useCase.execute('usr-001', { role: 'gestor' });

    expect(mockRepo.update).toHaveBeenCalledWith(
      'usr-001',
      expect.objectContaining({ role: 'MANAGER' }),
    );
  });

  it('gera novo hash quando nova senha é fornecida', async () => {
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('new_hash' as never);

    await useCase.execute('usr-001', { password: 'nova_senha' });

    expect(bcrypt.hash).toHaveBeenCalledWith('nova_senha', 10);
    expect(mockRepo.update).toHaveBeenCalledWith(
      'usr-001',
      expect.objectContaining({ passwordHash: 'new_hash' }),
    );
  });

  it('não inclui passwordHash quando senha não é fornecida', async () => {
    await useCase.execute('usr-001', { name: 'Novo Nome' });

    const call = (mockRepo.update as jest.Mock).mock.calls[0][1];
    expect(call.passwordHash).toBeUndefined();
  });

  it('não inclui campos ausentes no objeto de atualização', async () => {
    await useCase.execute('usr-001', { name: 'Apenas Nome' });

    const call = (mockRepo.update as jest.Mock).mock.calls[0][1];
    expect(call.role).toBeUndefined();
    expect(call.email).toBeUndefined();
    expect(call.passwordHash).toBeUndefined();
  });

  it('lança ForbiddenException se quem não é DEV tentar atribuir o papel dev a outra pessoa', async () => {
    await expect(
      useCase.execute('usr-001', { role: 'dev' }, { id: 'usr-999', role: 'ADMIN' }),
    ).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
    expect(mockSpotLookup.lookup).not.toHaveBeenCalled();
  });

  it('permite um DEV atribuir o papel dev a outro usuário', async () => {
    await useCase.execute('usr-001', { role: 'dev' }, { id: 'usr-999', role: 'DEV' });

    expect(mockRepo.update).toHaveBeenCalledWith(
      'usr-001',
      expect.objectContaining({ role: 'DEV' }),
    );
  });

  it('nega por padrão (deny-by-default) se requester não for informado', async () => {
    await expect(useCase.execute('usr-001', { role: 'dev' })).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('permite auto-restauração pra dev quando o próprio TradeSpot confirma o setor TEI', async () => {
    // Um DEV que trocou o próprio papel pra "gestor" (pra testar) perde a
    // permissão local, mas o TradeSpot (fonte de verdade) ainda resolve essa
    // pessoa pra DEV — então a auto-restauração é permitida.
    (mockSpotLookup.lookup as jest.Mock).mockResolvedValue({
      name: 'Carlos', role: 'DEV', status: 'ACTIVE', department: 'TEI',
    });

    await useCase.execute('usr-001', { role: 'dev' }, { id: 'usr-001', role: 'MANAGER' });

    expect(mockSpotLookup.lookup).toHaveBeenCalledWith('carlos@test.com');
    expect(mockRepo.update).toHaveBeenCalledWith(
      'usr-001',
      expect.objectContaining({ role: 'DEV' }),
    );
  });

  it('nega auto-restauração se o alvo é o próprio usuário mas o TradeSpot não confirma DEV', async () => {
    (mockSpotLookup.lookup as jest.Mock).mockResolvedValue({
      name: 'Carlos', role: 'OPERATOR', status: 'ACTIVE', department: 'Vendas',
    });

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
