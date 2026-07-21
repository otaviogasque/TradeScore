import { Injectable } from '@nestjs/common';
import { BigQueryService } from '../../../infra/bigquery/bigquery.service';
import { InadimplenteSourceRow } from '../domain/inadimplente-source-row';

const TABLE = 'leads-ts.Financeiro.inadimplentes';

// Limiar de dias em atraso a partir do qual um título é considerado
// inadimplência para fins de sincronização.
const MIN_DAYS_OVERDUE = 15;

// O SDK do BigQuery devolve DATE/TIMESTAMP como wrappers (BigQueryDate,
// BigQueryTimestamp) com uma propriedade `.value` — normalizamos aqui para
// que o resto do módulo (mapper, strategy, ledger) só veja valores planos.
function extractValue(value: any): string | null {
  if (value == null) return null;
  if (typeof value === 'object' && 'value' in value) return value.value;
  return value;
}

function extractNumber(value: any): number | null {
  const raw = extractValue(value);
  if (raw == null) return null;
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

@Injectable()
export class BigQueryInadimplentesAdapter {
  constructor(private readonly bigQueryService: BigQueryService) {}

  async fetchAll(): Promise<InadimplenteSourceRow[]> {
    const client = this.bigQueryService.getClient();
    const [rows] = await client.query({
      query: `
        SELECT
          id, real_id, data_vencimento, dias_atraso, cliente, descricao,
          forma_recebimento, centro_custo, unidade, parcela, parcelas_total,
          valor, valor_cents, eh_distrato, profile, email, telefone, _carregado_em
        FROM \`${TABLE}\`
        WHERE dias_atraso >= @minDaysOverdue
      `,
      params: { minDaysOverdue: MIN_DAYS_OVERDUE },
    });
    return rows.map((row: any) => this.normalize(row));
  }

  private normalize(row: any): InadimplenteSourceRow {
    return {
      id: extractValue(row.id) ?? '',
      realId: extractValue(row.real_id),
      dueDate: extractValue(row.data_vencimento),
      daysOverdue: extractNumber(row.dias_atraso),
      customerName: extractValue(row.cliente),
      description: extractValue(row.descricao),
      paymentMethod: extractValue(row.forma_recebimento),
      costCenter: extractValue(row.centro_custo),
      unit: extractValue(row.unidade),
      installmentNumber: extractValue(row.parcela),
      totalInstallments: extractValue(row.parcelas_total),
      amount: extractNumber(row.valor),
      amountCents: extractNumber(row.valor_cents),
      isWrittenOff: extractNumber(row.eh_distrato),
      profile: extractValue(row.profile),
      email: extractValue(row.email),
      phone: extractValue(row.telefone),
      loadedAt: extractValue(row._carregado_em),
    };
  }
}
