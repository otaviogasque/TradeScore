import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { SyncRunStatus, SyncRunType } from '@prisma/client';

@Injectable()
export class SyncRunsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: { type: SyncRunType; triggeredById?: string }) {
    return this.prisma.syncRun.create({ data });
  }

  findRunning() {
    return this.prisma.syncRun.findFirst({ where: { status: 'RUNNING' } });
  }

  finish(
    id: string,
    data: {
      status: SyncRunStatus;
      totalRecords?: number;
      createdCount?: number;
      skippedCount?: number;
      updatedCount?: number;
      errorCount?: number;
      errorMessage?: string;
    },
  ) {
    return this.prisma.syncRun.update({
      where: { id },
      data: { ...data, finishedAt: new Date() },
    });
  }

  findById(id: string) {
    return this.prisma.syncRun.findUnique({
      where: { id },
      include: { triggeredBy: { select: { id: true, name: true } } },
    });
  }

  findAll(limit = 25) {
    return this.prisma.syncRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: limit,
      include: { triggeredBy: { select: { id: true, name: true } } },
    });
  }
}
