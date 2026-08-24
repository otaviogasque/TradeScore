import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { TradeScoreStatusRow } from '../domain/tradescore-status-row';

@Injectable()
export class BigQueryOutboxRepository {
  constructor(private readonly prisma: PrismaService) {}

  enqueue(negotiationId: string, rows: TradeScoreStatusRow[]) {
    return this.prisma.bigQueryOutbox.create({
      data: { negotiationId, payload: rows as any },
    });
  }

  /**
   * FAILED volta para a fila junto com PENDING — a falha típica é
   * indisponibilidade momentânea do BigQuery, e reter o registro serve
   * justamente para reenviar. `attempts` limita o retry infinito de uma linha
   * que o BigQuery rejeita por conteúdo (schema incompatível, por exemplo),
   * que nenhuma tentativa extra vai resolver.
   */
  findPending(limit: number, maxAttempts: number) {
    return this.prisma.bigQueryOutbox.findMany({
      where: { status: { in: ['PENDING', 'FAILED'] }, attempts: { lt: maxAttempts } },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
  }

  markSent(ids: string[]) {
    return this.prisma.bigQueryOutbox.updateMany({
      where: { id: { in: ids } },
      data: { status: 'SENT', sentAt: new Date(), lastError: null },
    });
  }

  /**
   * `attempts` é incrementado mesmo em falha de lote inteiro para que uma linha
   * envenenada não bloqueie a fila para sempre — depois de maxAttempts ela sai
   * do findPending e fica registrada com o erro para inspeção.
   */
  async markFailed(ids: string[], errorMessage: string) {
    return this.prisma.bigQueryOutbox.updateMany({
      where: { id: { in: ids } },
      data: {
        status: 'FAILED',
        lastError: errorMessage.slice(0, 1000),
        attempts: { increment: 1 },
      },
    });
  }

  countByStatus() {
    return this.prisma.bigQueryOutbox.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
  }
}
