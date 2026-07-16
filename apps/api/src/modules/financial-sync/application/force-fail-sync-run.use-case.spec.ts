import { ConflictException, NotFoundException } from '@nestjs/common';
import { ForceFailSyncRunUseCase } from './force-fail-sync-run.use-case';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { SyncLockRepository } from '../infra/sync-lock.repository';

describe('ForceFailSyncRunUseCase', () => {
  let syncRunsRepository: Partial<SyncRunsRepository>;
  let syncLockRepository: Partial<SyncLockRepository>;
  let useCase: ForceFailSyncRunUseCase;

  beforeEach(() => {
    syncRunsRepository = {
      findById: jest.fn(),
      finish: jest.fn().mockResolvedValue({ id: 'run-1', status: 'FAILED' }),
    };
    syncLockRepository = { release: jest.fn().mockResolvedValue(undefined) };

    useCase = new ForceFailSyncRunUseCase(
      syncRunsRepository as SyncRunsRepository,
      syncLockRepository as SyncLockRepository,
    );
  });

  it('lança NotFoundException quando a run não existe', async () => {
    (syncRunsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('run-inexistente')).rejects.toThrow(NotFoundException);
    expect(syncLockRepository.release).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando a run não está RUNNING', async () => {
    (syncRunsRepository.findById as jest.Mock).mockResolvedValue({ id: 'run-1', status: 'COMPLETED' });

    await expect(useCase.execute('run-1')).rejects.toThrow(ConflictException);
    expect(syncRunsRepository.finish).not.toHaveBeenCalled();
    expect(syncLockRepository.release).not.toHaveBeenCalled();
  });

  it('marca a run como FAILED e libera o lock quando ela está RUNNING', async () => {
    (syncRunsRepository.findById as jest.Mock).mockResolvedValue({ id: 'run-1', status: 'RUNNING' });

    await useCase.execute('run-1');

    expect(syncRunsRepository.finish).toHaveBeenCalledWith(
      'run-1',
      expect.objectContaining({ status: 'FAILED' }),
    );
    expect(syncLockRepository.release).toHaveBeenCalled();
  });
});
