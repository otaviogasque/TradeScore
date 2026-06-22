import { ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { CreateUsersUseCase } from './create-users.use-case';
import { UsersRepository } from '../infra/users.repository';

const mockCreatedUser = {
  id: 'usr-001',
  name: 'Ana Gestora',
  email: 'ana@test.com',
  role: 'MANAGER',
  department: 'Vendas',
  phone: null,
  ddi: null,
  passwordHash: 'hashed_pw',
  refreshTokenHash: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockRepo: Partial<UsersRepository> = {
  findByEmail: jest.fn(),
  create: jest.fn().mockResolvedValue(mockCreatedUser),
};

describe('CreateUsersUseCase', () => {
  let useCase: CreateUsersUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new CreateUsersUseCase(mockRepo as UsersRepository);
    (mockRepo.findByEmail as jest.Mock).mockResolvedValue(null);
  });

  it('cria usuário e retorna resposta sem dados sensíveis', async () => {
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('hashed_pw' as never);
    const dto = { name: 'Ana Gestora', email: 'ana@test.com', password: 'senha123', role: 'gestor' };

    const result = await useCase.execute(dto as any);

    expect(result.id).toBe('usr-001');
    expect(result.role).toBe('gestor');
    expect('passwordHash' in result).toBe(false);
    expect('refreshTokenHash' in result).toBe(false);
  });

  it('gera hash da senha via bcrypt antes de persistir', async () => {
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('hashed_pw' as never);
    const dto = { name: 'Test', email: 'test@test.com', password: 'senha_plain', role: 'operador' };

    await useCase.execute(dto as any);

    expect(bcrypt.hash).toHaveBeenCalledWith('senha_plain', 10);
    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ passwordHash: 'hashed_pw' }),
    );
  });

  it('converte role frontend para Prisma ao persistir', async () => {
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('h' as never);
    const dto = { name: 'Admin', email: 'adm@test.com', password: '123', role: 'admin' };

    await useCase.execute(dto as any);

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'ADMIN' }),
    );
  });

  it('lança ConflictException quando e-mail já está em uso', async () => {
    (mockRepo.findByEmail as jest.Mock).mockResolvedValue(mockCreatedUser);
    const dto = { name: 'Dup', email: 'ana@test.com', password: '123', role: 'operador' };

    await expect(useCase.execute(dto as any)).rejects.toThrow(ConflictException);
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  it('inclui campos opcionais quando fornecidos', async () => {
    jest.spyOn(bcrypt, 'hash').mockResolvedValue('h' as never);
    const dto = {
      name: 'Ana',
      email: 'ana2@test.com',
      password: '123',
      role: 'gestor',
      department: 'Financeiro',
      phone: '11999990000',
      ddi: '+55',
    };

    await useCase.execute(dto as any);

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ department: 'Financeiro', phone: '11999990000', ddi: '+55' }),
    );
  });
});
