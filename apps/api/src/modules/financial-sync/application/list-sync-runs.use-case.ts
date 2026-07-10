import { Injectable } from '@nestjs/common';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { toSyncRunResponse } from '../domain/sync-run.entity';

@Injectable()
export class ListSyncRunsUseCase {
  constructor(private readonly syncRunsRepository: SyncRunsRepository) {}

  async execute(limit?: number) {
    const runs = await this.syncRunsRepository.findAll(limit);
    return runs.map(toSyncRunResponse);
  }
}
