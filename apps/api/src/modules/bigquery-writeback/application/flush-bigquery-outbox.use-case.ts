import { Injectable, Logger } from '@nestjs/common';
import { BigQueryOutboxRepository } from '../infra/bigquery-outbox.repository';
import { BigQueryStatusAdapter } from '../infra/bigquery-status.adapter';
import { TradeScoreStatusRow } from '../domain/tradescore-status-row';

/** Entradas da fila por execução. Cada entrada rende 1 linha por parcela coberta. */
const OUTBOX_BATCH = 500;
/** Teto de linhas por chamada ao BigQuery, bem abaixo do limite de payload da API. */
const INSERT_CHUNK = 2000;
/** Depois disso a entrada sai da fila: o erro é de conteúdo, não de disponibilidade. */
const MAX_ATTEMPTS = 5;

export interface FlushResult {
  processedEntries: number;
  insertedRows: number;
  failedEntries: number;
  errorMessage?: string;
}

@Injectable()
export class FlushBigQueryOutboxUseCase {
  private readonly logger = new Logger(FlushBigQueryOutboxUseCase.name);

  constructor(
    private readonly outboxRepository: BigQueryOutboxRepository,
    private readonly adapter: BigQueryStatusAdapter,
  ) {}

  async execute(): Promise<FlushResult> {
    const entries = await this.outboxRepository.findPending(OUTBOX_BATCH, MAX_ATTEMPTS);
    if (entries.length === 0) {
      return { processedEntries: 0, insertedRows: 0, failedEntries: 0 };
    }

    const ids = entries.map((entry) => entry.id);
    const rows = entries.flatMap((entry) => entry.payload as unknown as TradeScoreStatusRow[]);

    try {
      // Fatiar em blocos evita estourar o payload da API do BigQuery quando
      // várias negociações grandes caem no mesmo lote.
      for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
        await this.adapter.insert(rows.slice(i, i + INSERT_CHUNK));
      }
      await this.outboxRepository.markSent(ids);
      this.logger.log(`Devolvidas ${rows.length} linha(s) de ${ids.length} negociação(ões).`);
      return { processedEntries: ids.length, insertedRows: rows.length, failedEntries: 0 };
    } catch (error: any) {
      // O lote inteiro é marcado como falho mesmo que parte tenha entrado. O
      // destino é append-only e a view lê a mais recente por source_id, então
      // reenviar duplica linha de histórico — nunca corrompe o estado atual.
      // Perder a devolução seria pior.
      const message = error?.message ?? 'Erro desconhecido ao escrever no BigQuery';
      await this.outboxRepository.markFailed(ids, message);
      this.logger.error(`Falha ao devolver lote de ${ids.length} entrada(s): ${message}`);
      return {
        processedEntries: 0,
        insertedRows: 0,
        failedEntries: ids.length,
        errorMessage: message,
      };
    }
  }
}
