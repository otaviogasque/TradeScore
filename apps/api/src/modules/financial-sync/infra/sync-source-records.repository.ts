import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { SyncRecordAction } from '@prisma/client';
import { syncFinancialTitleStatuses } from '../../negotiations/domain/negotiation-installments';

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

// Postgres/Prisma limitam o total de bind variables por query (~32767). Uma
// carga inicial facilmente supera isso num único IN (...) — ex.: 84979
// installments válidos numa massa real. Processar em lotes evita o erro
// "too many bind variables in prepared statement".
const IN_CLAUSE_BATCH_SIZE = 20000;
// SyncSourceRecordInput tem 9 campos — cada um vira uma bind variable por
// linha em createMany, então 3000 linhas (~27000 binds) fica com folga
// segura abaixo do limite do Postgres/Prisma.
const CREATE_MANY_BATCH_SIZE = 3000;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

@Injectable()
export class SyncSourceRecordsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createMany(records: SyncSourceRecordInput[]) {
    if (records.length === 0) return { count: 0 };
    let count = 0;
    for (const batch of chunk(records, CREATE_MANY_BATCH_SIZE)) {
      const result = await this.prisma.syncSourceRecord.createMany({ data: batch });
      count += result.count;
    }
    return { count };
  }

  /** externalIds já processados com sucesso em qualquer execução anterior — base da idempotência por linha. */
  /** Parcelas criadas pelo sync para estes ids de origem (só as que ainda existem). */
  private async installmentIdsFor(sourceSystem: string, externalIds: string[]): Promise<string[]> {
    const ids: string[] = [];
    for (const lote of chunk(externalIds, IN_CLAUSE_BATCH_SIZE)) {
      const rows = await this.prisma.syncSourceRecord.findMany({
        where: { sourceSystem, externalId: { in: lote }, action: 'CREATED', installmentId: { not: null } },
        select: { installmentId: true },
      });
      for (const r of rows) if (r.installmentId) ids.push(r.installmentId);
    }
    return ids;
  }

  /**
   * Parcela futura (PENDING, vinda de parcelas_recebimento) que passou a constar
   * em `inadimplentes` venceu: vira OVERDUE. O sync só acrescenta parcela nova —
   * sem isto ela ficaria PENDING para sempre, fora do valor vencido do aluno.
   * Só mexe em PENDING: parcela renegociada, paga ou cancelada fica como está.
   */
  async promotePendingToOverdue(sourceSystem: string, externalIds: string[]): Promise<number> {
    const installmentIds = await this.installmentIdsFor(sourceSystem, externalIds);
    let total = 0;
    for (const lote of chunk(installmentIds, IN_CLAUSE_BATCH_SIZE)) {
      const { count } = await this.prisma.installment.updateMany({
        where: { id: { in: lote }, status: 'PENDING', deletedAt: null },
        data: { status: 'OVERDUE' },
      });
      total += count;
    }
    return total;
  }

  /**
   * Parcela futura que a origem deu como paga (parcelas_recebimento.pago): vira
   * PAID e o título é recalculado, com a mesma regra da baixa por negociação.
   * Sem isto, paga antes de vencer ela continuaria PENDING e, passado o
   * vencimento, pareceria dívida. Só mexe em PENDING — a menos que
   * `includeOverdue` (histórico pago ligado): aí a vencida que a origem deu como
   * paga também sai da dívida, em vez de ficar OVERDUE para sempre.
   */
  async markPendingAsPaid(
    sourceSystem: string,
    externalIds: string[],
    options: { includeOverdue?: boolean; limit?: number } = {},
  ): Promise<number> {
    const statuses: ('PENDING' | 'OVERDUE')[] = options.includeOverdue ? ['PENDING', 'OVERDUE'] : ['PENDING'];
    // Teto de baixas por carga (histórico pago): a primeira carga com o histórico
    // podia ter milhares de vencidas a baixar e estourar o tempo da função.
    const limit = options.limit ?? Infinity;
    const installmentIds = await this.installmentIdsFor(sourceSystem, externalIds);
    let total = 0;
    for (const lote of chunk(installmentIds, IN_CLAUSE_BATCH_SIZE)) {
      if (total >= limit) break;
      total += await this.prisma.$transaction(async (tx) => {
        const pendentes = await tx.installment.findMany({
          where: { id: { in: lote }, status: { in: statuses }, deletedAt: null },
          select: { id: true, amount: true, financialTitleId: true },
          ...(Number.isFinite(limit) && { take: limit - total }),
        });
        const agora = new Date();
        for (const i of pendentes) {
          await tx.installment.update({ where: { id: i.id }, data: { status: 'PAID', paidAmount: i.amount, paidAt: agora } });
        }
        await syncFinancialTitleStatuses(tx, [...new Set(pendentes.map((i) => i.financialTitleId))]);
        return pendentes.length;
      }, { timeout: 60_000 });
    }
    return total;
  }

  async findCreatedExternalIds(sourceSystem: string, externalIds: string[]): Promise<Set<string>> {
    if (externalIds.length === 0) return new Set();
    const result = new Set<string>();
    for (const batch of chunk(externalIds, IN_CLAUSE_BATCH_SIZE)) {
      const rows = await this.prisma.syncSourceRecord.findMany({
        where: { sourceSystem, externalId: { in: batch }, action: 'CREATED' },
        select: { externalId: true },
      });
      for (const row of rows) result.add(row.externalId);
    }
    return result;
  }

  /** Registros de uma run específica — base da consulta de quarentena (default: só os rejeitados). */
  async findByRun(
    syncRunId: string,
    opts?: { action?: SyncRecordAction; page?: number; limit?: number },
  ) {
    const page = opts?.page && opts.page > 0 ? opts.page : 1;
    const limit = opts?.limit && opts.limit > 0 ? opts.limit : 25;
    const where = { syncRunId, action: opts?.action ?? ('ERROR' as SyncRecordAction) };

    const [data, total] = await Promise.all([
      this.prisma.syncSourceRecord.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.syncSourceRecord.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  /** Resolve, para cada groupKey já visto, qual FinancialTitle o representa — base do "append vs. criar". */
  async findFinancialTitleIdsByGroupKeys(
    sourceSystem: string,
    groupKeys: string[],
  ): Promise<Map<string, string>> {
    if (groupKeys.length === 0) return new Map();
    const map = new Map<string, string>();
    for (const batch of chunk(groupKeys, IN_CLAUSE_BATCH_SIZE)) {
      const rows = await this.prisma.syncSourceRecord.findMany({
        where: { sourceSystem, externalGroupId: { in: batch }, financialTitleId: { not: null } },
        select: { externalGroupId: true, financialTitleId: true },
        distinct: ['externalGroupId'],
      });
      for (const row of rows) {
        if (row.externalGroupId && row.financialTitleId) map.set(row.externalGroupId, row.financialTitleId);
      }
    }
    return map;
  }
}
