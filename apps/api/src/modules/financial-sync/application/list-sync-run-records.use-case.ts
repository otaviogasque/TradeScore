import { Injectable, NotFoundException } from '@nestjs/common';
import { SyncRecordAction } from '@prisma/client';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { SyncSourceRecordsRepository } from '../infra/sync-source-records.repository';

@Injectable()
export class ListSyncRunRecordsUseCase {
  constructor(
    private readonly syncRunsRepository: SyncRunsRepository,
    private readonly syncSourceRecordsRepository: SyncSourceRecordsRepository,
  ) {}

  async execute(syncRunId: string, opts?: { action?: SyncRecordAction; page?: number; limit?: number }) {
    const run = await this.syncRunsRepository.findById(syncRunId);
    if (!run) throw new NotFoundException(`SyncRun ${syncRunId} não encontrado`);
    return this.syncSourceRecordsRepository.findByRun(syncRunId, opts);
  }
}
