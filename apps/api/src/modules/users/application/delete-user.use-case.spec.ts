import { NotFoundException } from '@nestjs/common';
import { DeleteUserUseCase } from './delete-user.use-case';
import { UsersRepository } from '../infra/users.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

const mockExisting = {
  id: 'usr-001',
  name: 'Pedro',
  email: 'pedro@test.com',
  role: 'OPERATOR',
  deletedAt: null,
};

const mockRepo: Partial<UsersRepository> = {
  findById: jest.fn(),
  softDelete: jest.fn().mockResolvedValue(undefined),
};

describe('DeleteUserUseCase', () => {
  let useCase: DeleteUserUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new DeleteUserUseCase(mockRepo as UsersRepository, new TtlCacheService());
    (mockRepo.findById as jest.Mock).mockResolvedValue(mockExisting);
  });

  it('chama softDelete com o id correto', async () => {
    await useCase.execute('usr-001');
    expect(mockRepo.softDelete).toHaveBeenCalledWith('usr-001');
  });

  it('lança NotFoundException quando usuário não existe', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('usr-ghost')).rejects.toThrow(NotFoundException);
    expect(mockRepo.softDelete).not.toHaveBeenCalled();
  });

  it('verifica existência pelo id correto antes de deletar', async () => {
    await useCase.execute('usr-001');

    expect(mockRepo.findById).toHaveBeenCalledWith('usr-001');
    expect(mockRepo.softDelete).toHaveBeenCalledWith('usr-001');
  });
});
