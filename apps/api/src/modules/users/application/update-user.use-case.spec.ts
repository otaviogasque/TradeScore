import { NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UpdateUserUseCase } from './update-user.use-case';
import { UsersRepository } from '../infra/users.repository';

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

describe('UpdateUserUseCase', () => {
  let useCase: UpdateUserUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new UpdateUserUseCase(mockRepo as UsersRepository);
    (mockRepo.findById as jest.Mock).mockResolvedValue(mockExisting);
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
});
