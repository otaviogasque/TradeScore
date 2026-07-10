import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { SyncLockRepository } from '../infra/sync-lock.repository';
import { toSyncRunResponse } from '../domain/sync-run.entity';

@Injectable()
export class ForceFailSyncRunUseCase {
  constructor(
    private readonly syncRunsRepository: SyncRunsRepository,
    private readonly syncLockRepository: SyncLockRepository,
  ) {}

  async execute(id: string) {
    const run = await this.syncRunsRepository.findById(id);
    if (!run) throw new NotFoundException(`SyncRun ${id} não encontrado`);
    if (run.status !== 'RUNNING') {
      throw new ConflictException('Esta sincronização não está em execução.');
    }

    const finished = await this.syncRunsRepository.finish(id, {
      status: 'FAILED',
      errorMessage: 'Sincronização encerrada manualmente por um administrador.',
    });
    await this.syncLockRepository.release();
    return toSyncRunResponse(finished);
  }
}
