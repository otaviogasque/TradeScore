import { BigQueryInadimplentesAdapter } from './bigquery-inadimplentes.adapter';
import { BigQueryService } from '../../../infra/bigquery/bigquery.service';

function makeBigQueryServiceMock(rows: any[]) {
  const query = jest.fn().mockResolvedValue([rows]);
  return { getClient: jest.fn().mockReturnValue({ query }) } as unknown as BigQueryService;
}

describe('BigQueryInadimplentesAdapter', () => {
  it('normaliza wrappers BigQueryDate/BigQueryTimestamp (propriedade .value)', async () => {
    const bigQueryService = makeBigQueryServiceMock([
      {
        id: 'row-1',
        real_id: 'mysql-1',
        data_vencimento: { value: '2026-08-01' },
        dias_atraso: 3,
        cliente: 'João Silva',
        descricao: 'Curso X',
        forma_recebimento: 'pix',
        centro_custo: 'Vendas',
        unidade: 'SP',
        parcela: '1',
        parcelas_total: '3',
        valor: 150,
        valor_cents: 15000,
        eh_distrato: 0,
        profile: 'lead',
        email: 'joao@example.com',
        telefone: '11999999999',
        _carregado_em: { value: '2026-07-09T10:00:00.000Z' },
      },
    ]);
    const adapter = new BigQueryInadimplentesAdapter(bigQueryService);

    const [row] = await adapter.fetchAll();

    expect(row.dueDate).toBe('2026-08-01');
    expect(row.loadedAt).toBe('2026-07-09T10:00:00.000Z');
    expect(row.realId).toBe('mysql-1');
    expect(row.daysOverdue).toBe(3);
    expect(row.amountCents).toBe(15000);
  });

  it('aceita valores já planos (sem wrapper) sem quebrar', async () => {
    const bigQueryService = makeBigQueryServiceMock([
      {
        id: 'row-2',
        real_id: null,
        data_vencimento: '2026-09-01',
        dias_atraso: null,
        cliente: 'Maria',
        descricao: null,
        forma_recebimento: null,
        centro_custo: null,
        unidade: null,
        parcela: '2',
        parcelas_total: '2',
        valor: null,
        valor_cents: null,
        eh_distrato: null,
        profile: null,
        email: null,
        telefone: null,
        _carregado_em: null,
      },
    ]);
    const adapter = new BigQueryInadimplentesAdapter(bigQueryService);

    const [row] = await adapter.fetchAll();

    expect(row.dueDate).toBe('2026-09-01');
    expect(row.realId).toBeNull();
    expect(row.amount).toBeNull();
  });

  it('consulta a tabela leads-ts.Financeiro.inadimplentes', async () => {
    const query = jest.fn().mockResolvedValue([[]]);
    const bigQueryService = {
      getClient: jest.fn().mockReturnValue({ query }),
    } as unknown as BigQueryService;
    const adapter = new BigQueryInadimplentesAdapter(bigQueryService);

    await adapter.fetchAll();

    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.stringContaining('leads-ts.Financeiro.inadimplentes'),
      }),
    );
  });

  it('filtra por dias_atraso >= 15 via parâmetro', async () => {
    const query = jest.fn().mockResolvedValue([[]]);
    const bigQueryService = {
      getClient: jest.fn().mockReturnValue({ query }),
    } as unknown as BigQueryService;
    const adapter = new BigQueryInadimplentesAdapter(bigQueryService);

    await adapter.fetchAll();

    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.stringContaining('WHERE dias_atraso >= @minDaysOverdue'),
        params: { minDaysOverdue: 15 },
      }),
    );
  });
});
