import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

const SYNC_LOCK_ID = 'financial-sync';

@Injectable()
export class SyncLockRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Atômico: INSERT com conflito de PK garante exclusão mútua real, sem janela de corrida. */
  async tryAcquire(): Promise<boolean> {
    try {
      await this.prisma.syncLock.create({ data: { id: SYNC_LOCK_ID } });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2002') return false;
      throw err;
    }
  }

  /** Best-effort: só para diagnóstico/observabilidade, não afeta a exclusão mútua. */
  attach(syncRunId: string) {
    return this.prisma.syncLock.update({
      where: { id: SYNC_LOCK_ID },
      data: { syncRunId },
    });
  }

  release() {
    return this.prisma.syncLock.deleteMany({ where: { id: SYNC_LOCK_ID } });
  }

  findLock() {
    return this.prisma.syncLock.findUnique({ where: { id: SYNC_LOCK_ID } });
  }
}
