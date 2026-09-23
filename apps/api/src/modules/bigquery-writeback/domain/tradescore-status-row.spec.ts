import { buildStatusRows, NegotiationStatusSnapshot } from './tradescore-status-row';

const EXPORTED_AT = new Date('2026-08-24T18:00:00.000Z');

function snapshot(overrides: Partial<NegotiationStatusSnapshot> = {}): NegotiationStatusSnapshot {
  return {
    negotiationId: 'neg-1',
    customerName: 'Daniel Gaspar',
    customerEmail: 'danielgasp@gmail.com',
    status: 'AGREED',
    discountApprovalStatus: null,
    originalAmount: 1000,
    proposedAmount: 800,
    discountAmount: 200,
    amountRecovered: 400,
    remainingBalance: 400,
    plannedInstallments: 4,
    updatedAt: new Date('2026-08-24T17:30:00.000Z'),
    sourceIds: ['319643'],
    ...overrides,
  };
}

describe('buildStatusRows', () => {
  it('gera uma linha por parcela coberta', () => {
    const rows = buildStatusRows(snapshot({ sourceIds: ['1', '2', '3'] }), EXPORTED_AT);

    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.source_id)).toEqual(['1', '2', '3']);
    // Os dados da negociação se repetem em todas — é o fan-out esperado, já que
    // a inadimplentes tem uma linha por parcela.
    expect(new Set(rows.map((r) => r.negotiation_id))).toEqual(new Set(['neg-1']));
  });

  it('converte Decimal do Prisma para number', () => {
    // O Decimal do Prisma não é number: chega como objeto com toString().
    const decimal = { toString: () => '1234.56' };
    const [row] = buildStatusRows(snapshot({ proposedAmount: decimal }), EXPORTED_AT);

    expect(row.proposed_amount).toBe(1234.56);
    expect(typeof row.proposed_amount).toBe('number');
  });

  it('mantém null onde a negociação não tem valor, em vez de virar 0', () => {
    const [row] = buildStatusRows(
      snapshot({ amountRecovered: null, discountAmount: undefined }),
      EXPORTED_AT,
    );

    // 0 significaria "nada recuperado"; null significa "ainda não apurado".
    expect(row.amount_recovered).toBeNull();
    expect(row.discount_amount).toBeNull();
  });

  it('descarta parcela sem id de origem — não há com o que casar do outro lado', () => {
    const rows = buildStatusRows(snapshot({ sourceIds: ['1', '', '  ', '2'] }), EXPORTED_AT);

    expect(rows.map((r) => r.source_id)).toEqual(['1', '2']);
  });

  it('deduplica id de origem repetido', () => {
    const rows = buildStatusRows(snapshot({ sourceIds: ['7', '7', '8'] }), EXPORTED_AT);

    expect(rows.map((r) => r.source_id)).toEqual(['7', '8']);
  });

  it('devolve lista vazia quando nenhuma parcela veio do BigQuery', () => {
    expect(buildStatusRows(snapshot({ sourceIds: [] }), EXPORTED_AT)).toEqual([]);
  });

  it('separa o instante do evento do instante da exportação', () => {
    // A view do BigQuery desempata por negotiation_updated_at: um lote atrasado
    // não pode sobrescrever um evento mais novo que já chegou.
    const [row] = buildStatusRows(snapshot(), EXPORTED_AT);

    expect(row.negotiation_updated_at).toBe('2026-08-24T17:30:00.000Z');
    expect(row.exported_at).toBe('2026-08-24T18:00:00.000Z');
  });

  it('aceita updatedAt como string', () => {
    const [row] = buildStatusRows(
      snapshot({ updatedAt: '2026-08-24T17:30:00.000Z' }),
      EXPORTED_AT,
    );

    expect(row.negotiation_updated_at).toBe('2026-08-24T17:30:00.000Z');
  });
});

/**
 * Contrato entre o sync (que ENTRA dados do BigQuery) e o writeback (que DEVOLVE).
 *
 * Os dois dependem do mesmo campo — `sync_source_records.externalId` — sem que
 * nada os ligasse. Em 21/09/2026 o sync passou a gravar o `id` ali, o writeback
 * continuou tratando o valor como `real_id`, e a view do BigQuery juntava por
 * `real_id`. Medido: 20,5% das devolucoes colariam o status no devedor errado.
 *
 * Este teste quebra se alguem mudar a chave de um lado so.
 */
import { externalIdFor } from '../../financial-sync/domain/financial-sync.mapper';

describe('contrato sync -> writeback', () => {
  // Valores reais do ledger: `id` e `real_id` sao numeros diferentes da mesma faixa.
  const linhaDaOrigem = { id: '223036', realId: '176126' } as any;

  it('o sync grava no ledger o `id` da origem, nao o `real_id`', () => {
    expect(externalIdFor(linhaDaOrigem)).toBe('223036');
  });

  it('o writeback devolve exatamente o que o sync gravou, como source_id', () => {
    const gravadoNoLedger = externalIdFor(linhaDaOrigem);

    const [linha] = buildStatusRows(snapshot({ sourceIds: [gravadoNoLedger] }), EXPORTED_AT);

    expect(linha.source_id).toBe('223036');
    expect(linha.source_id).not.toBe(linhaDaOrigem.realId);
    // O nome antigo nao pode voltar: a view do BigQuery junta por source_id = i.id.
    expect(linha).not.toHaveProperty('real_id');
  });
});
