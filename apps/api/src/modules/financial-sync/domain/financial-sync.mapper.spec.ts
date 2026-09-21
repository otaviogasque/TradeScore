import {
  externalIdFor,
  groupInadimplenteRows,
  mapRowToInstallmentDraft,
} from './financial-sync.mapper';
import { InadimplenteSourceRow } from './inadimplente-source-row';
import { FinancialTitleGroupingStrategy } from './financial-title-grouping.strategy';

function makeRow(overrides: Partial<InadimplenteSourceRow> = {}): InadimplenteSourceRow {
  return {
    id: 'row-1',
    realId: 'mysql-pk-1',
    dueDate: '2026-08-01',
    daysOverdue: 0,
    customerName: 'João Silva',
    description: 'Curso X',
    paymentMethod: 'pix',
    costCenter: 'Vendas',
    unit: 'SP',
    installmentNumber: '1',
    totalInstallments: '3',
    amount: 150,
    amountCents: 15000,
    isWrittenOff: 0,
    profile: 'lead',
    email: 'joao@example.com',
    phone: '11999999999',
    loadedAt: '2026-07-09T10:00:00Z',
    ...overrides,
  };
}

describe('externalIdFor', () => {
  // Invertido em 21/09/2026: a chave passou a ser `id`, nao `real_id`. O
  // real_id e regenerado a cada recarga do ETL (43% de sobrevivencia entre a
  // carga de 24/08 e a origem de 18/09, contra 99% do id), entao usa-lo como
  // chave de idempotencia fazia cada sync reinserir mais da metade da carteira.
  // Ver o comentario de externalIdFor para a medicao completa.
  it('usa id da BigQuery, que e estavel entre recargas', () => {
    expect(externalIdFor(makeRow({ realId: 'mysql-1', id: 'bq-1' }))).toBe('bq-1');
  });

  it('cai para real_id quando id vem vazio', () => {
    expect(externalIdFor(makeRow({ realId: 'mysql-1', id: '' }))).toBe('mysql-1');
  });

  it('nao devolve undefined quando os dois faltam', () => {
    expect(externalIdFor(makeRow({ realId: null, id: '' }))).toBe('');
  });

  it('normaliza id numerico para string', () => {
    expect(externalIdFor(makeRow({ realId: null, id: 192014 as any }))).toBe('192014');
  });
});

describe('mapRowToInstallmentDraft', () => {
  it('mapeia linha válida usando valor_cents (precisão)', () => {
    const result = mapRowToInstallmentDraft(makeRow({ amount: 999, amountCents: 15000 }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.installment.amount).toBe(150);
  });

  it('usa valor (float) quando valor_cents ausente', () => {
    const result = mapRowToInstallmentDraft(makeRow({ amountCents: null, amount: 150.5 }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.installment.amount).toBe(150.5);
  });

  it('deriva status OVERDUE quando dias_atraso > 0', () => {
    const result = mapRowToInstallmentDraft(makeRow({ daysOverdue: 5 }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.installment.status).toBe('OVERDUE');
  });

  it('deriva status PENDING quando dias_atraso é 0 ou nulo', () => {
    const result = mapRowToInstallmentDraft(makeRow({ daysOverdue: null }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.installment.status).toBe('PENDING');
  });

  it('rejeita quando data_vencimento ausente', () => {
    expect(mapRowToInstallmentDraft(makeRow({ dueDate: null })).ok).toBe(false);
  });

  it('rejeita quando parcela não é numérica', () => {
    expect(mapRowToInstallmentDraft(makeRow({ installmentNumber: 'abc' })).ok).toBe(false);
  });

  it('rejeita quando parcela é negativa', () => {
    expect(mapRowToInstallmentDraft(makeRow({ installmentNumber: '-1' })).ok).toBe(false);
  });

  it('aceita parcela=0 como não numerada pela origem (não rejeita)', () => {
    const result = mapRowToInstallmentDraft(makeRow({ installmentNumber: '0', totalInstallments: '0' }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.installment.sequenceNumber).toBe(0);
      expect(result.installment.isUnnumbered).toBe(true);
    }
  });

  it('marca isUnnumbered=false quando a parcela vem numerada pela origem', () => {
    const result = mapRowToInstallmentDraft(makeRow({ installmentNumber: '1' }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.installment.isUnnumbered).toBe(false);
  });

  it('rejeita quando valor e valor_cents estão ausentes', () => {
    expect(mapRowToInstallmentDraft(makeRow({ amount: null, amountCents: null })).ok).toBe(false);
  });
});

describe('groupInadimplenteRows', () => {
  it('agrupa linhas com a mesma chave de estratégia em um único título', () => {
    const rows = [
      makeRow({ id: 'r1', realId: 'mysql-1', installmentNumber: '1' }),
      makeRow({ id: 'r2', realId: 'mysql-2', installmentNumber: '2' }),
      makeRow({ id: 'r3', realId: 'mysql-3', installmentNumber: '3' }),
    ];
    const { groups, rejections } = groupInadimplenteRows(rows);
    expect(groups).toHaveLength(1);
    expect(groups[0].installments).toHaveLength(3);
    expect(rejections).toHaveLength(0);
  });

  it('usa a estratégia injetada em vez da padrão', () => {
    const fakeStrategy: FinancialTitleGroupingStrategy = {
      groupKeyFor: (row) => row.id,
    };
    const rows = [makeRow({ id: 'r1' }), makeRow({ id: 'r2' })];
    const { groups } = groupInadimplenteRows(rows, fakeStrategy);
    expect(groups).toHaveLength(2);
  });

  it('marca isWrittenOff=true quando qualquer linha do grupo tem eh_distrato=1', () => {
    const rows = [
      makeRow({ id: 'r1', installmentNumber: '1', isWrittenOff: 0 }),
      makeRow({ id: 'r2', installmentNumber: '2', isWrittenOff: 1 }),
    ];
    const { groups } = groupInadimplenteRows(rows);
    expect(groups[0].title.isWrittenOff).toBe(true);
  });

  it('usa a linha mais recente (_carregado_em) como canônica para dados cadastrais', () => {
    const rows = [
      makeRow({
        id: 'r1',
        installmentNumber: '1',
        email: 'antigo@example.com',
        loadedAt: '2026-01-01T00:00:00Z',
      }),
      makeRow({
        id: 'r2',
        installmentNumber: '2',
        email: 'antigo@example.com',
        loadedAt: '2026-07-01T00:00:00Z',
      }),
    ];
    const { groups } = groupInadimplenteRows(rows);
    expect(groups[0].customerIdentity.email).toBe('antigo@example.com');
  });

  it('descarta o grupo inteiro e rejeita todas as linhas quando falta nome do cliente', () => {
    const rows = [makeRow({ id: 'r1', customerName: null })];
    const { groups, rejections } = groupInadimplenteRows(rows);
    expect(groups).toHaveLength(0);
    expect(rejections).toHaveLength(1);
  });

  it('rejeita apenas a linha inválida, mantendo as demais do grupo', () => {
    const rows = [
      makeRow({ id: 'r1', installmentNumber: '1' }),
      makeRow({ id: 'r2', installmentNumber: '2', dueDate: null }),
    ];
    const { groups, rejections } = groupInadimplenteRows(rows);
    expect(groups[0].installments).toHaveLength(1);
    expect(rejections).toHaveLength(1);
  });

  it('mantém todas as parcelas não numeradas (parcela=0) do mesmo grupo, sem descartar nenhuma', () => {
    const rows = [
      makeRow({ id: 'r1', realId: 'mysql-1', installmentNumber: '0', totalInstallments: '0', dueDate: '2026-01-10' }),
      makeRow({ id: 'r2', realId: 'mysql-2', installmentNumber: '0', totalInstallments: '0', dueDate: '2026-02-10' }),
      makeRow({ id: 'r3', realId: 'mysql-3', installmentNumber: '0', totalInstallments: '0', dueDate: '2026-03-10' }),
    ];
    const { groups, rejections } = groupInadimplenteRows(rows);
    expect(rejections).toHaveLength(0);
    expect(groups).toHaveLength(1);
    expect(groups[0].installments).toHaveLength(3);
    expect(groups[0].installments.every((i) => i.isUnnumbered)).toBe(true);
  });
});
