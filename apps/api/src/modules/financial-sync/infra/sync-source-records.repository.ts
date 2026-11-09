import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { SyncRecordAction } from '@prisma/client';
import { syncFinancialTitleStatuses } from '../../negotiations/domain/negotiation-installments';
import { tabela } from '../../../infra/prisma/schema-qualificado';
import type { PaidAtSource } from './bigquery-inadimplentes.adapter';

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
// Parcelas por transação na baixa das pagas na origem. Cada título afetado é
// recalculado dentro da transação (3 consultas); 100 fica longe do timeout.
const MARK_PAID_TX_BATCH_SIZE = 100;

const OPEN_STATUSES = ['PENDING', 'OVERDUE'] as const;

/** Mesmo valor ao centavo. Valor ausente na origem nunca "bate". */
function sameCents(a: number | null | undefined, b: number): boolean {
  if (a == null || !Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.round(a * 100) === Math.round(b * 100);
}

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
   * Dá baixa (PAID) nas parcelas ainda em aberto aqui — PENDING ou OVERDUE — que
   * a origem dá como pagas, e recalcula o título com a mesma regra da baixa por
   * negociação. Sem isto, a parcela paga na origem continuava contando como
   * dívida e aparecia para negociar (ver fetchPaidAtSource).
   *
   * Só baixa quando o VALOR da origem bate com o da parcela, ao centavo. Ao
   * renegociar, o financeiro reaproveita a linha da parcela antiga para a
   * entrada do acordo: mesmo id, `pago`, mas outro valor (caso real: parcela 3
   * de R$ 498,11 virou "<aluno> - renegociação" de R$ 298,80). Essa parcela NÃO
   * foi paga; baixá-la tiraria do acordo uma dívida que existe. Valor diferente
   * fica como está e só entra na contagem `amountMismatch`.
   *
   * Parcela RENEGOTIATED, PAID ou CANCELLED não é tocada: o filtro de status vai
   * dentro do próprio UPDATE, então uma negociação criada no meio do caminho
   * (que marca as parcelas RENEGOTIATED sob FOR UPDATE) vence a corrida.
   *
   * `limit` é o teto de baixas por carga: cada título recalculado custa algumas
   * consultas, e a carga roda perto do limite de 300 s da função.
   */
  async markPaidAtSource(
    sourceSystem: string,
    paidAtSource: PaidAtSource[],
    options: { limit?: number } = {},
  ): Promise<{ paid: number; amountMismatch: number }> {
    const limit = options.limit ?? Infinity;
    const valorNaOrigem = new Map<string, number | null>();
    for (const p of paidAtSource) valorNaOrigem.set(p.externalId, p.amount);

    // 1. Quais delas ainda estão em aberto aqui, e com o mesmo valor.
    const aBaixar = new Map<string, string>(); // installmentId -> financialTitleId
    let amountMismatch = 0;
    for (const lote of chunk([...valorNaOrigem.keys()], IN_CLAUSE_BATCH_SIZE)) {
      const abertas = await this.prisma.syncSourceRecord.findMany({
        where: {
          sourceSystem,
          externalId: { in: lote },
          action: 'CREATED',
          installment: { status: { in: [...OPEN_STATUSES] }, deletedAt: null },
        },
        select: { externalId: true, installment: { select: { id: true, amount: true, financialTitleId: true } } },
      });
      for (const { externalId, installment } of abertas) {
        if (!installment || aBaixar.has(installment.id)) continue;
        if (!sameCents(valorNaOrigem.get(externalId), Number(installment.amount))) {
          amountMismatch++;
          continue;
        }
        aBaixar.set(installment.id, installment.financialTitleId);
      }
    }

    // 2. Baixa em transações curtas: uma transação só com milhares de parcelas e
    // títulos estouraria o timeout dela.
    const installmentIds = [...aBaixar.keys()].slice(0, Number.isFinite(limit) ? limit : undefined);
    let paid = 0;
    for (const lote of chunk(installmentIds, MARK_PAID_TX_BATCH_SIZE)) {
      paid += await this.prisma.$transaction(async (tx) => {
        // paidAmount = amount da própria linha: a origem não informa valor pago
        // separado, e o valor já foi conferido acima.
        const baixadas = await tx.$queryRaw<{ financialTitleId: string }[]>`
          UPDATE ${tabela('installments')}
             SET status = 'PAID', "paidAmount" = amount, "paidAt" = now(), "updatedAt" = now()
           WHERE id = ANY(${lote}) AND status IN ('PENDING', 'OVERDUE') AND "deletedAt" IS NULL
          RETURNING "financialTitleId"
        `;
        await syncFinancialTitleStatuses(tx, [...new Set(baixadas.map((b) => b.financialTitleId))]);
        return baixadas.length;
      }, { timeout: 60_000 });
    }
    return { paid, amountMismatch };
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
