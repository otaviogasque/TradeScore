import { Injectable, Logger } from '@nestjs/common';
import { NegotiationSnapshotRepository } from '../infra/negotiation-snapshot.repository';
import { BigQueryOutboxRepository } from '../infra/bigquery-outbox.repository';
import { buildStatusRows } from '../domain/tradescore-status-row';

@Injectable()
export class EnqueueNegotiationStatusUseCase {
  private readonly logger = new Logger(EnqueueNegotiationStatusUseCase.name);

  constructor(
    private readonly snapshotRepository: NegotiationSnapshotRepository,
    private readonly outboxRepository: BigQueryOutboxRepository,
  ) {}

  /**
   * Chamado depois que uma negociação muda de estado. NUNCA lança: devolver
   * status ao BigQuery é subproduto da operação, e uma falha aqui não pode
   * derrubar o fechamento de um acordo. O custo de engolir o erro é uma
   * devolução perdida, registrada no log — bem menor que o de propagar.
   */
  async execute(negotiationId: string): Promise<void> {
    try {
      const snapshot = await this.snapshotRepository.findSnapshot(negotiationId);
      if (!snapshot) {
        this.logger.warn(`Negociação ${negotiationId} não encontrada — nada a devolver.`);
        return;
      }

      const rows = buildStatusRows(snapshot, new Date());
      if (rows.length === 0) {
        // Negociação sobre parcelas que não vieram do BigQuery (criadas à mão):
        // não há id de origem com que casar do outro lado. Não é erro.
        this.logger.debug(
          `Negociação ${negotiationId} não cobre parcela nenhuma vinda do BigQuery — nada a devolver.`,
        );
        return;
      }

      await this.outboxRepository.enqueue(negotiationId, rows);
    } catch (error: any) {
      this.logger.error(
        `Falha ao enfileirar devolução da negociação ${negotiationId}: ${error?.message}`,
        error?.stack,
      );
    }
  }
}
