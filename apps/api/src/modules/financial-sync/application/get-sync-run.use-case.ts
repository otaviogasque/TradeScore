import { Injectable, NotFoundException } from '@nestjs/common';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { toSyncRunResponse } from '../domain/sync-run.entity';

@Injectable()
export class GetSyncRunUseCase {
  constructor(private readonly syncRunsRepository: SyncRunsRepository) {}

  async execute(id: string) {
    const run = await this.syncRunsRepository.findById(id);
    if (!run) throw new NotFoundException(`SyncRun ${id} não encontrado`);
    return toSyncRunResponse(run);
  }
}
