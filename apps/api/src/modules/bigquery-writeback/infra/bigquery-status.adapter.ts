import { Injectable } from '@nestjs/common';
import { BigQueryService } from '../../../infra/bigquery/bigquery.service';
import {
  TRADESCORE_STATUS_DATASET,
  TRADESCORE_STATUS_TABLE,
  TradeScoreStatusRow,
} from '../domain/tradescore-status-row';

@Injectable()
export class BigQueryStatusAdapter {
  constructor(private readonly bigQueryService: BigQueryService) {}

  /**
   * Escreve o lote via streaming insert. Erros parciais do BigQuery (algumas
   * linhas aceitas, outras rejeitadas) chegam como `err.errors`, e não como
   * exceção — sem desempacotar isso, um lote meio gravado passaria por sucesso.
   */
  async insert(rows: TradeScoreStatusRow[]): Promise<void> {
    if (rows.length === 0) return;

    const table = this.bigQueryService
      .getClient()
      .dataset(TRADESCORE_STATUS_DATASET)
      .table(TRADESCORE_STATUS_TABLE);

    try {
      await table.insert(rows);
    } catch (error: any) {
      const partial = error?.errors;
      if (Array.isArray(partial) && partial.length > 0) {
        const detail = partial
          .slice(0, 3)
          .map((e: any) => JSON.stringify(e?.errors ?? e))
          .join(' | ');
        throw new Error(
          `BigQuery rejeitou ${partial.length} de ${rows.length} linha(s): ${detail}`,
        );
      }
      throw error;
    }
  }
}
