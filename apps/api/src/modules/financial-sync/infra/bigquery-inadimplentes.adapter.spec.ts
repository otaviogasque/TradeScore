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

  describe('fetchUpcomingForDebtors', () => {
    const linhas = [
      { id: 'f1', parcela: '3', data_vencimento: { value: '2026-12-01' }, valor: 100, pago: false },
      { id: 'p1', parcela: '1', data_vencimento: { value: '2025-01-01' }, valor: 100, pago: true },
    ];
    const montar = () => {
      const query = jest.fn().mockResolvedValue([linhas]);
      const adapter = new BigQueryInadimplentesAdapter({
        getClient: jest.fn().mockReturnValue({ query }),
      } as unknown as BigQueryService);
      return { query, adapter };
    };

    // 09/11/2026: o nome vem diferente nas duas tabelas depois de renegociar.
    it('o JOIN com as dívidas vencidas não compara o cliente', async () => {
      const { query, adapter } = montar();

      await adapter.fetchUpcomingForDebtors();

      const sql: string = query.mock.calls[0][0].query;
      expect(sql).not.toMatch(/p\.cliente\)?\s*,?\s*''\)\)\)?\s*=\s*dv\.c\b/);
      expect(sql).not.toContain('dv.c ');
      expect(sql).toContain('= dv.d');
      expect(sql).toContain('= dv.cc');
      expect(sql).toContain('= dv.u');
      expect(sql).toContain('= dv.t');
    });

    it('padrão: só as futuras não pagas — pagas não são pedidas', async () => {
      const { query, adapter } = montar();

      const result = await adapter.fetchUpcomingForDebtors();

      expect(query.mock.calls[0][0].query).toContain('OR FALSE');
      expect(result.upcoming.map((r) => r.id)).toEqual(['f1']);
      expect(result.paidHistory).toEqual([]);
    });

    it('com histórico pago: pagas também voltam como linhas com paid=true', async () => {
      const { query, adapter } = montar();

      const result = await adapter.fetchUpcomingForDebtors({ includePaidHistory: true });

      expect(query.mock.calls[0][0].query).toContain('OR p.pago');
      expect(result.upcoming.map((r) => r.id)).toEqual(['f1']);
      expect(result.paidHistory).toEqual([expect.objectContaining({ id: 'p1', paid: true, dueDate: '2025-01-01' })]);
    });
  });

  describe('fetchOpenAtSource', () => {
    it('traz toda parcela NÃO paga de parcelas_recebimento, com valor e vencimento', async () => {
      const query = jest.fn().mockResolvedValue([
        [
          { id: 7, real_id: 'x', valor: 498.11, valor_cents: 49811, data_vencimento: { value: '2026-12-10' } },
          { id: null, real_id: 'r2', valor: 10.5, valor_cents: null, data_vencimento: null },
          { id: null, real_id: null, valor: 1, valor_cents: 100, data_vencimento: '2026-12-01' },
        ],
      ]);
      const adapter = new BigQueryInadimplentesAdapter({
        getClient: jest.fn().mockReturnValue({ query }),
      } as unknown as BigQueryService);

      const result = await adapter.fetchOpenAtSource();

      const sql: string = query.mock.calls[0][0].query;
      expect(sql).toContain('leads-ts.Financeiro.parcelas_recebimento');
      expect(sql).toContain('WHERE NOT pago');
      expect(result).toEqual([
        { externalId: '7', amount: 498.11, dueDate: '2026-12-10' },
        { externalId: 'r2', amount: 10.5, dueDate: null },
      ]);
    });
  });

  describe('fetchPaidAtSource', () => {
    const montar = (linhas: any[]) => {
      const query = jest.fn().mockResolvedValue([linhas]);
      const adapter = new BigQueryInadimplentesAdapter({
        getClient: jest.fn().mockReturnValue({ query }),
      } as unknown as BigQueryService);
      return { query, adapter };
    };

    it('traz TODA parcela paga, sem JOIN com inadimplentes (o aluno que quitou sai de lá)', async () => {
      const { query, adapter } = montar([]);

      await adapter.fetchPaidAtSource();

      const sql: string = query.mock.calls[0][0].query;
      expect(sql).toContain('leads-ts.Financeiro.parcelas_recebimento');
      expect(sql).toContain('WHERE pago');
      expect(sql).not.toMatch(/JOIN|inadimplentes`/);
    });

    it('marca a linha anotada como renegociação, calculando no BigQuery (sem trazer o nome)', async () => {
      const { query, adapter } = montar([
        { id: 1, real_id: null, valor: 2094.44, valor_cents: 209444, renegociacao: true },
        { id: 2, real_id: null, valor: 2963.8, valor_cents: 296380, renegociacao: false },
      ]);

      const result = await adapter.fetchPaidAtSource();

      const sql: string = query.mock.calls[0][0].query;
      expect(sql).toMatch(/REGEXP_CONTAINS\(.*renegocia/s);
      // cliente/descricao só entram dentro da expressão; nenhum vira coluna.
      expect(sql.replace(/REGEXP_CONTAINS\([^]*?\) AS agrupado/, '')).not.toMatch(/\b(cliente|descricao)\b/);
      expect(result).toEqual([
        { externalId: '1', amount: 2094.44, renegotiation: true },
        { externalId: '2', amount: 2963.8 },
      ]);
    });

    it('marca o pagamento agrupado, sem confundir com distrato ou renegociação (17/12/2026)', async () => {
      const { query, adapter } = montar([{ id: 1, real_id: null, valor: 1196, valor_cents: 119600, renegociacao: false, agrupado: true }]);

      expect(await adapter.fetchPaidAtSource()).toEqual([{ externalId: '1', amount: 1196, groupedPayment: true }]);

      const sql: string = query.mock.calls[0][0].query;
      expect(sql).toContain("r'renegocia|distrato') AS agrupado");
      const padrao = new RegExp(sql.match(/LOWER\(IFNULL\(cliente, ''\)\), r'([^']+)'/)![1]);
      for (const sim of [
        'fulano - pgto parcelas 10/11/2026 e 10/12/2026',
        'fulano - pgto parcela 11/10 e 11/11/2026',
        'fulano - parcela de 25/10/26 25/12/26 e 25/01/26',
        'fulano - quitacao parcela 06/02/2023 ate 06/11/2026',
      ]) expect(sim).toMatch(padrao);
      for (const nao of ['fulano', 'fulano - pgto parcela 03/12/2026', 'fulano - pgto parcela 17/11/2026 - cartao final 7939']) {
        expect(nao).not.toMatch(padrao);
      }
    });

    it('usa valor_cents quando há, senão valor; id cai para real_id; linha sem id é descartada', async () => {
      const { adapter } = montar([
        { id: 465313, real_id: 'x', valor: 498.11, valor_cents: 49811 },
        { id: 'p2', real_id: null, valor: 10.5, valor_cents: null },
        { id: null, real_id: 'r3', valor: null, valor_cents: null },
        { id: null, real_id: null, valor: 1, valor_cents: 100 },
      ]);

      const result = await adapter.fetchPaidAtSource();

      expect(result).toEqual([
        { externalId: '465313', amount: 498.11 },
        { externalId: 'p2', amount: 10.5 },
        { externalId: 'r3', amount: null },
      ]);
    });
  });
});
