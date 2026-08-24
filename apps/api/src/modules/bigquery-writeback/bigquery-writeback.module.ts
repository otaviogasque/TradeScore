import { Module } from '@nestjs/common';
import { BigQueryWritebackController } from './presentation/bigquery-writeback.controller';
import { EnqueueNegotiationStatusUseCase } from './application/enqueue-negotiation-status.use-case';
import { FlushBigQueryOutboxUseCase } from './application/flush-bigquery-outbox.use-case';
import { BigQueryOutboxRepository } from './infra/bigquery-outbox.repository';
import { BigQueryStatusAdapter } from './infra/bigquery-status.adapter';
import { NegotiationSnapshotRepository } from './infra/negotiation-snapshot.repository';

/**
 * Devolução TradeScore → BigQuery. Exporta apenas o caso de uso de
 * enfileiramento: quem muda negociação depende dele, e de mais nada daqui.
 */
@Module({
  controllers: [BigQueryWritebackController],
  providers: [
    EnqueueNegotiationStatusUseCase,
    FlushBigQueryOutboxUseCase,
    BigQueryOutboxRepository,
    BigQueryStatusAdapter,
    NegotiationSnapshotRepository,
  ],
  exports: [EnqueueNegotiationStatusUseCase],
})
export class BigQueryWritebackModule {}
