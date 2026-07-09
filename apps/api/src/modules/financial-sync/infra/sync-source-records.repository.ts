import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { SyncRecordAction } from '@prisma/client';

export interface SyncSourceRecordInput {
  syncRunId: string;
  sourceSystem: string;
  externalId: string;
  externalGroupId?: string | null;
  action: SyncRecordAction;
  financialTitleId?: string | null;
  installmentId?: string | null;
  rawPayload: any;
  errorMessage?: string | null;
}

@Injectable()
export class SyncSourceRecordsRepository {
  constructor(private readonly prisma: PrismaService) {}

  createMany(records: SyncSourceRecordInput[]) {
    if (records.length === 0) return Promise.resolve({ count: 0 });
    return this.prisma.syncSourceRecord.createMany({ data: records });
  }

  /** externalIds já processados com sucesso em qualquer execução anterior — base da idempotência por linha. */
  async findCreatedExternalIds(sourceSystem: string, externalIds: string[]): Promise<Set<string>> {
    if (externalIds.length === 0) return new Set();
    const rows = await this.prisma.syncSourceRecord.findMany({
      where: { sourceSystem, externalId: { in: externalIds }, action: 'CREATED' },
      select: { externalId: true },
    });
    return new Set(rows.map((row) => row.externalId));
  }

  /** Resolve, para cada groupKey já visto, qual FinancialTitle o representa — base do "append vs. criar". */
  async findFinancialTitleIdsByGroupKeys(
    sourceSystem: string,
    groupKeys: string[],
  ): Promise<Map<string, string>> {
    if (groupKeys.length === 0) return new Map();
    const rows = await this.prisma.syncSourceRecord.findMany({
      where: { sourceSystem, externalGroupId: { in: groupKeys }, financialTitleId: { not: null } },
      select: { externalGroupId: true, financialTitleId: true },
      distinct: ['externalGroupId'],
    });
    const map = new Map<string, string>();
    for (const row of rows) {
      if (row.externalGroupId && row.financialTitleId) map.set(row.externalGroupId, row.financialTitleId);
    }
    return map;
  }
}
