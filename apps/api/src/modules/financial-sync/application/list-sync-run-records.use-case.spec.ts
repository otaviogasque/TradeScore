import { NotFoundException } from '@nestjs/common';
import { ListSyncRunRecordsUseCase } from './list-sync-run-records.use-case';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { SyncSourceRecordsRepository } from '../infra/sync-source-records.repository';

describe('ListSyncRunRecordsUseCase', () => {
  let syncRunsRepository: Partial<SyncRunsRepository>;
  let syncSourceRecordsRepository: Partial<SyncSourceRecordsRepository>;
  let useCase: ListSyncRunRecordsUseCase;

  beforeEach(() => {
    syncRunsRepository = { findById: jest.fn() };
    syncSourceRecordsRepository = { findByRun: jest.fn() };

    useCase = new ListSyncRunRecordsUseCase(
      syncRunsRepository as SyncRunsRepository,
      syncSourceRecordsRepository as SyncSourceRecordsRepository,
    );
  });

  it('lança NotFoundException quando a run não existe', async () => {
    (syncRunsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('run-inexistente')).rejects.toThrow(NotFoundException);
    expect(syncSourceRecordsRepository.findByRun).not.toHaveBeenCalled();
  });

  it('delega ao repositório e retorna os registros paginados quando a run existe', async () => {
    (syncRunsRepository.findById as jest.Mock).mockResolvedValue({ id: 'run-1' });
    (syncSourceRecordsRepository.findByRun as jest.Mock).mockResolvedValue({
      data: [{ id: 'rec-1', action: 'ERROR' }],
      total: 1,
      page: 1,
      limit: 25,
    });

    const result = await useCase.execute('run-1', { page: 1, limit: 25 });

    expect(syncSourceRecordsRepository.findByRun).toHaveBeenCalledWith('run-1', { page: 1, limit: 25 });
    expect(result.total).toBe(1);
  });
});
