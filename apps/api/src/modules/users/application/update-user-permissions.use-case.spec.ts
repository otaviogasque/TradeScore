import { NotFoundException } from '@nestjs/common';
import { UpdateUserPermissionsUseCase } from './update-user-permissions.use-case';
import { UsersRepository } from '../infra/users.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

const mockRepo: Partial<UsersRepository> = {
  findById: jest.fn(),
  update: jest.fn(),
};

describe('UpdateUserPermissionsUseCase', () => {
  let useCase: UpdateUserPermissionsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new UpdateUserPermissionsUseCase(mockRepo as UsersRepository, new TtlCacheService());
  });

  it('lança NotFoundException quando o usuário não existe', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute('usr-1', { manage_users: true })).rejects.toThrow(NotFoundException);
  });

  it('salva as chaves enviadas quando o usuário ainda não tem customPermissions', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({ id: 'usr-1', role: 'OPERATOR', customPermissions: null });
    (mockRepo.update as jest.Mock).mockResolvedValue({ id: 'usr-1', role: 'OPERATOR', customPermissions: { manage_users: true } });

    await useCase.execute('usr-1', { manage_users: true });

    expect(mockRepo.update).toHaveBeenCalledWith('usr-1', { customPermissions: { manage_users: true } });
  });

  it('faz merge com customPermissions já existentes, sem apagar outras chaves', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue({
      id: 'usr-1',
      role: 'OPERATOR',
      customPermissions: { manage_users: true, view_reports: true },
    });
    (mockRepo.update as jest.Mock).mockResolvedValue({});

    await useCase.execute('usr-1', { manage_users: false });

    expect(mockRepo.update).toHaveBeenCalledWith('usr-1', {
      customPermissions: { manage_users: false, view_reports: true },
    });
  });
});
