import { SyncSourceRecordsRepository, paidAtSourceSettles, MAX_REOPEN_PER_RUN } from './sync-source-records.repository';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('SyncSourceRecordsRepository', () => {
  let prisma: { syncSourceRecord: { findMany: jest.Mock; createMany: jest.Mock; count: jest.Mock } };
  let repository: SyncSourceRecordsRepository;

  beforeEach(() => {
    prisma = { syncSourceRecord: { findMany: jest.fn(), createMany: jest.fn(), count: jest.fn() } };
    repository = new SyncSourceRecordsRepository(prisma as unknown as PrismaService);
  });

  describe('createMany', () => {
    it('processa em lotes quando excede o tamanho máximo de um createMany e soma os counts', async () => {
      const records = Array.from({ length: 7000 }, (_, i) => ({
        syncRunId: 'run-1',
        sourceSystem: 'bigquery_inadimplentes',
        externalId: `ext-${i}`,
        action: 'CREATED' as const,
        rawPayload: {},
      }));
      prisma.syncSourceRecord.createMany.mockImplementation(async ({ data }) => ({ count: data.length }));

      const result = await repository.createMany(records);

      expect(prisma.syncSourceRecord.createMany).toHaveBeenCalledTimes(3);
      expect(result).toEqual({ count: 7000 });
    });

    it('não chama o banco quando a lista de registros está vazia', async () => {
      const result = await repository.createMany([]);
      expect(prisma.syncSourceRecord.createMany).not.toHaveBeenCalled();
      expect(result).toEqual({ count: 0 });
    });
  });

  describe('findCreatedExternalIds', () => {
    it('processa em lotes quando excede o tamanho máximo de um IN (...) e agrega o resultado', async () => {
      const externalIds = Array.from({ length: 45000 }, (_, i) => `ext-${i}`);
      prisma.syncSourceRecord.findMany.mockImplementation(async ({ where }) => {
        return (where.externalId.in as string[]).map((externalId: string) => ({ externalId }));
      });

      const result = await repository.findCreatedExternalIds('bigquery_inadimplentes', externalIds);

      expect(prisma.syncSourceRecord.findMany).toHaveBeenCalledTimes(3);
      expect(result.size).toBe(45000);
      expect(result.has('ext-0')).toBe(true);
      expect(result.has('ext-44999')).toBe(true);
    });

    it('não chama o banco quando a lista de externalIds está vazia', async () => {
      const result = await repository.findCreatedExternalIds('bigquery_inadimplentes', []);
      expect(prisma.syncSourceRecord.findMany).not.toHaveBeenCalled();
      expect(result.size).toBe(0);
    });
  });

  describe('findFinancialTitleIdsByGroupKeys', () => {
    it('processa em lotes e mescla os resultados de todas as páginas num único Map', async () => {
      const groupKeys = Array.from({ length: 45000 }, (_, i) => `group-${i}`);
      prisma.syncSourceRecord.findMany.mockImplementation(async ({ where }) => {
        return (where.externalGroupId.in as string[]).map((externalGroupId: string) => ({
          externalGroupId,
          financialTitleId: `title-${externalGroupId}`,
        }));
      });

      const result = await repository.findFinancialTitleIdsByGroupKeys('bigquery_inadimplentes', groupKeys);

      expect(prisma.syncSourceRecord.findMany).toHaveBeenCalledTimes(3);
      expect(result.size).toBe(45000);
      expect(result.get('group-0')).toBe('title-group-0');
    });
  });

  it('promotePendingToOverdue com a lista do começo da carga: só as pendentes, sem voltar ao ledger', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const repo = new SyncSourceRecordsRepository({ ...prisma, installment: { updateMany } } as unknown as PrismaService);
    const base = { financialTitleId: 't', customerId: 'c', amount: 1, dueDate: new Date(), titleStatus: 'OPEN', locked: false };
    const n = await repo.promotePendingToOverdue('bq', ['a', 'b'], [
      { ...base, externalId: 'a', id: 'i-a', status: 'PENDING' },
      { ...base, externalId: 'b', id: 'i-b', status: 'PAID' },
      { ...base, externalId: 'c', id: 'i-c', status: 'PENDING' },
    ]);
    expect(n).toBe(1);
    expect(prisma.syncSourceRecord.findMany).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ['i-a'] }, status: 'PENDING', deletedAt: null } }));
  });

  describe('markPaidAtSource', () => {
    // Banco de mentira: ledger (externalId -> parcela aberta) e o UPDATE cru, que
    // devolve as linhas de fato baixadas.
    function montar(abertas: Array<{ externalId: string; id: string; amount: number; financialTitleId?: string }>) {
      const queryRaw = jest.fn(async (strings: TemplateStringsArray, ...values: any[]) => {
        const ids: string[] = values.find((v) => Array.isArray(v));
        return ids.map((id) => ({ financialTitleId: abertas.find((a) => a.id === id)?.financialTitleId ?? 'title-1' }));
      });
      const tx = {
        $queryRaw: queryRaw,
        financialTitle: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn() },
        installment: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const db = {
        syncSourceRecord: {
          findMany: jest.fn(async ({ where }: any) =>
            abertas
              .filter((a) => where.externalId.in.includes(a.externalId))
              .map((a) => ({
                externalId: a.externalId,
                installment: { id: a.id, amount: a.amount, financialTitleId: a.financialTitleId ?? 'title-1' },
              })),
          ),
        },
        $transaction: jest.fn(async (fn: any) => fn(tx)),
      };
      return { repo: new SyncSourceRecordsRepository(db as unknown as PrismaService), db, queryRaw };
    }
    const idsBaixados = (queryRaw: jest.Mock) => queryRaw.mock.calls.flatMap((c) => c.slice(1).find((v: any) => Array.isArray(v)));

    it('caso real (09/11/2026): baixa a parcela paga com o mesmo valor e NÃO a linha reaproveitada como entrada do acordo', async () => {
      const { repo, queryRaw } = montar([
        { externalId: '465313', id: 'parcela-2', amount: 498.11 }, // paga em 30/09, mesmo valor
        { externalId: '465314', id: 'parcela-3', amount: 498.11 }, // virou "renegociação" de R$ 298,80
      ]);

      const result = await repo.markPaidAtSource('bigquery_inadimplentes', [
        { externalId: '465313', amount: 498.11 },
        { externalId: '465314', amount: 298.8 },
      ]);

      expect(result).toEqual({ paid: 1, amountMismatch: 1 });
      expect(idsBaixados(queryRaw)).toEqual(['parcela-2']);
    });

    it('só procura parcelas abertas (PENDING/OVERDUE) criadas pela carga', async () => {
      const { repo, db } = montar([]);

      await repo.markPaidAtSource('bigquery_inadimplentes', [{ externalId: 'x', amount: 1 }]);

      expect(db.syncSourceRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            action: 'CREATED',
            installment: { status: { in: ['PENDING', 'OVERDUE'] }, deletedAt: null },
          }),
        }),
      );
    });

    it('o UPDATE refiltra o status (negociação criada no meio do caminho vence) e qualifica o schema', async () => {
      const { repo, queryRaw } = montar([{ externalId: 'a', id: 'i-a', amount: 10 }]);

      await repo.markPaidAtSource('bigquery_inadimplentes', [{ externalId: 'a', amount: 10 }]);

      const sql = (queryRaw.mock.calls[0][0] as TemplateStringsArray).join('?');
      expect(sql).toContain("status IN ('PENDING', 'OVERDUE')");
      expect(sql).toContain('"deletedAt" IS NULL');
      expect(sql).toContain('"paidAmount" = amount');
      // tabela('installments') entra como valor Prisma.raw, não como texto solto.
      expect(sql).not.toMatch(/UPDATE\s+installments/);
    });

    it('valor ausente na origem nunca baixa; 11 centavos a menos, além do arredondamento aceito (10), também não', async () => {
      const { repo, queryRaw } = montar([
        { externalId: 'sem-valor', id: 'i1', amount: 100 },
        { externalId: 'centavo', id: 'i2', amount: 100 },
        { externalId: 'float', id: 'i3', amount: 0.3 },
      ]);

      const result = await repo.markPaidAtSource('bigquery_inadimplentes', [
        { externalId: 'sem-valor', amount: null },
        { externalId: 'centavo', amount: 99.89 },
        { externalId: 'float', amount: 0.1 + 0.2 }, // 0.30000000000000004 — bate ao centavo
      ]);

      expect(result).toEqual({ paid: 1, amountMismatch: 2 });
      expect(idsBaixados(queryRaw)).toEqual(['i3']);
    });

    it('caso real (28/11/2026): parcela paga atrasada, com juros, baixa; entrada de acordo não', async () => {
      const { repo, queryRaw } = montar([
        { externalId: '488068', id: 'outubro', amount: 2900 }, // paga em boleto por R$ 2.963,80
        { externalId: '488067', id: 'novembro', amount: 2900 }, // virou entrada de R$ 2.094,44
      ]);

      const result = await repo.markPaidAtSource('bigquery_inadimplentes', [
        { externalId: '488068', amount: 2963.8 },
        { externalId: '488067', amount: 2094.44, renegotiation: true },
      ]);

      expect(result).toEqual({ paid: 1, amountMismatch: 1 });
      expect(idsBaixados(queryRaw)).toEqual(['outubro']);
    });

    it('respeita o teto por carga e quebra a baixa em transações de até 100 parcelas', async () => {
      const abertas = Array.from({ length: 250 }, (_, i) => ({ externalId: `e${i}`, id: `i${i}`, amount: 5 }));
      const { repo, db, queryRaw } = montar(abertas);
      const pagas = abertas.map((a) => ({ externalId: a.externalId, amount: 5 }));

      const comTeto = await repo.markPaidAtSource('bigquery_inadimplentes', pagas, { limit: 120 });
      expect(comTeto.paid).toBe(120);
      expect(db.$transaction).toHaveBeenCalledTimes(2); // 100 + 20

      queryRaw.mockClear();
      db.$transaction.mockClear();
      const semTeto = await repo.markPaidAtSource('bigquery_inadimplentes', pagas);
      expect(semTeto.paid).toBe(250);
      expect(db.$transaction).toHaveBeenCalledTimes(3);
    });

    it('nada a baixar: não abre transação', async () => {
      const { repo, db } = montar([]);

      const result = await repo.markPaidAtSource('bigquery_inadimplentes', []);

      expect(result).toEqual({ paid: 0, amountMismatch: 0 });
      expect(db.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('cancelReplacedByRenegotiationAtSource', () => {
    function montar(abertas: Array<{ externalId: string; id: string; amount: number }>) {
      const updateMany = jest.fn(async () => ({ count: 1 }));
      const createMany = jest.fn(async () => ({ count: 0 }));
      const tx = {
        installment: { updateMany, aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }), findMany: jest.fn().mockResolvedValue([]) },
        financialTitle: { update: jest.fn(), findUnique: jest.fn().mockResolvedValue(null) },
        syncSourceRecord: { createMany },
      };
      const db = {
        syncSourceRecord: {
          findMany: jest.fn(async ({ where }: any) =>
            abertas
              .filter((a) => where.externalId.in.includes(a.externalId))
              .map((a) => ({ externalId: a.externalId, installment: { id: a.id, amount: a.amount, financialTitleId: 'title-1' } })),
          ),
        },
        $transaction: jest.fn(async (fn: any) => fn(tx)),
      };
      return { repo: new SyncSourceRecordsRepository(db as unknown as PrismaService), db, updateMany, createMany };
    }

    it('caso real (28/11/2026): cancela a parcela que virou entrada do acordo e grava o motivo no ledger', async () => {
      const { repo, updateMany, createMany } = montar([{ externalId: '488067', id: 'novembro', amount: 2900 }]);

      const result = await repo.cancelReplacedByRenegotiationAtSource(
        'bigquery_inadimplentes', [{ externalId: '488067', amount: 2094.44, renegotiation: true }], 'run-1',
      );

      expect(result).toEqual({ cancelled: 1 });
      expect(updateMany).toHaveBeenCalledWith({
        where: { id: 'novembro', status: { in: ['PENDING', 'OVERDUE'] }, deletedAt: null },
        data: { status: 'CANCELLED' },
      });
      const [{ data }] = (createMany.mock.calls[0] as any[]);
      expect(data[0]).toEqual(expect.objectContaining({
        syncRunId: 'run-1', externalId: '488067', installmentId: 'novembro', action: 'UPDATED',
        errorMessage: expect.stringContaining('renegociação feita no Financeiro'),
      }));
    });

    it('não toca linha sem marca de renegociação, nem a marcada com o mesmo valor (essa a baixa resolve)', async () => {
      const { repo, db, updateMany } = montar([
        { externalId: 'sem-marca', id: 'i1', amount: 100 },
        { externalId: 'mesmo-valor', id: 'i2', amount: 100 },
      ]);

      const result = await repo.cancelReplacedByRenegotiationAtSource('bigquery_inadimplentes', [
        { externalId: 'sem-marca', amount: 50 },
        { externalId: 'mesmo-valor', amount: 100, renegotiation: true },
      ], 'run-1');

      expect(result).toEqual({ cancelled: 0 });
      expect(updateMany).not.toHaveBeenCalled();
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('nada marcado como renegociação: nem consulta o banco', async () => {
      const { repo, db } = montar([]);

      expect(await repo.cancelReplacedByRenegotiationAtSource('bigquery_inadimplentes', [{ externalId: 'x', amount: 1 }], 'run-1'))
        .toEqual({ cancelled: 0 });
      expect(db.syncSourceRecord.findMany).not.toHaveBeenCalled();
    });

    it('respeita o teto por carga', async () => {
      const abertas = Array.from({ length: 5 }, (_, i) => ({ externalId: `e${i}`, id: `i${i}`, amount: 100 }));
      const { repo, updateMany } = montar(abertas);

      const result = await repo.cancelReplacedByRenegotiationAtSource(
        'bigquery_inadimplentes', abertas.map((a) => ({ externalId: a.externalId, amount: 60, renegotiation: true })), 'run-1', { limit: 2 },
      );

      expect(result).toEqual({ cancelled: 2 });
      expect(updateMany).toHaveBeenCalledTimes(2);
    });
  });

  describe('paidAtSourceSettles', () => {
    it('mesmo valor quita, com ou sem marca de renegociação (regra de sempre)', () => {
      expect(paidAtSourceSettles({ amount: 498.11 }, 498.11)).toBe(true);
      expect(paidAtSourceSettles({ amount: 498.11, renegotiation: true }, 498.11)).toBe(true);
    });

    it('valor maior até 30% acima (multa e juros) quita', () => {
      expect(paidAtSourceSettles({ amount: 2963.8 }, 2900)).toBe(true);
      expect(paidAtSourceSettles({ amount: 130 }, 100)).toBe(true);
    });

    it('mais de 30% acima não quita: não tem cara de juros', () => {
      expect(paidAtSourceSettles({ amount: 130.01 }, 100)).toBe(false);
      expect(paidAtSourceSettles({ amount: 500 }, 100)).toBe(false);
    });

    it('pagamento agrupado quita com qualquer valor maior, nunca com menor nem em renegociação (17/12/2026)', () => {
      expect(paidAtSourceSettles({ amount: 1863, groupedPayment: true }, 690)).toBe(true);
      expect(paidAtSourceSettles({ amount: 600, groupedPayment: true }, 690)).toBe(false);
      expect(paidAtSourceSettles({ amount: 1863, groupedPayment: true, renegotiation: true }, 690)).toBe(false);
    });

    it('linha marcada como renegociação só quita com o mesmo valor', () => {
      expect(paidAtSourceSettles({ amount: 105, renegotiation: true }, 100)).toBe(false);
    });

    it('valor menor só por arredondamento do Financeiro quita (casos reais de 18/12/2026)', () => {
      expect(paidAtSourceSettles({ amount: 498.0 }, 498.11)).toBe(true);
      expect(paidAtSourceSettles({ amount: 30.41 }, 30.43)).toBe(true);
      expect(paidAtSourceSettles({ amount: 2723.63 }, 2723.64)).toBe(true);
      expect(paidAtSourceSettles({ amount: 497.6 }, 498.11)).toBe(false);
      expect(paidAtSourceSettles({ amount: 30.39 }, 30.43)).toBe(false);
      expect(paidAtSourceSettles({ amount: 4998.9 }, 5000)).toBe(false);
      expect(paidAtSourceSettles({ amount: 498.0, renegotiation: true }, 498.11)).toBe(false);
    });

    it('valor menor, ausente ou parcela zerada nunca quita', () => {
      expect(paidAtSourceSettles({ amount: 298.8 }, 498.11)).toBe(false);
      expect(paidAtSourceSettles({ amount: null }, 100)).toBe(false);
      expect(paidAtSourceSettles({ amount: 10 }, 0)).toBe(false);
    });
  });

  // 13/11/2026: upgrade/downsell reescreve o plano em parcelas_recebimento e as
  // parcelas a vencer daqui ficavam com os valores antigos.
  describe('reconcileUpcomingWithSource', () => {
    const today = new Date('2026-11-13T12:00:00Z');
    const futura = (externalId: string, amount: number, dueDate = '2026-12-10', financialTitleId = 'title-1') => ({
      externalId,
      installment: { id: `inst-${externalId}`, amount, dueDate: new Date(dueDate), financialTitleId },
    });

    function montar(acompanhadas: ReturnType<typeof futura>[]) {
      const tx = {
        installment: {
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 750 } }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        financialTitle: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn() },
      };
      const db = {
        syncSourceRecord: { findMany: jest.fn().mockResolvedValue(acompanhadas) },
        $transaction: jest.fn(async (fn: any) => fn(tx)),
      };
      return { repo: new SyncSourceRecordsRepository(db as unknown as PrismaService), db, tx };
    }
    const open = (externalId: string, amount: number | null, dueDate: string | null = '2026-12-10') => ({ externalId, amount, dueDate });

    it('só olha parcela PENDING a vencer, sem negociação, em título aberto', async () => {
      const { repo, db } = montar([]);

      await repo.reconcileUpcomingWithSource('bigquery_inadimplentes', { open: [open('x', 1)], paidIds: [], overdueIds: [] }, { today });

      const where = db.syncSourceRecord.findMany.mock.calls[0][0].where;
      expect(where).toMatchObject({
        sourceSystem: 'bigquery_inadimplentes',
        action: 'CREATED',
        installment: {
          status: 'PENDING',
          deletedAt: null,
          dueDate: { gte: new Date('2026-11-13T00:00:00Z') },
          negotiationCoverage: { none: {} },
          financialTitle: { deletedAt: null, status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
        },
      });
    });

    it('upgrade: valor e vencimento novos da origem; total do título recalculado', async () => {
      const { repo, tx } = montar([futura('a', 500), futura('b', 500), futura('c', 500)]);

      const r = await repo.reconcileUpcomingWithSource(
        'bigquery_inadimplentes',
        { open: [open('a', 750), open('b', 500, '2026-12-15'), open('c', 500)], paidIds: [], overdueIds: [] },
        { today },
      );

      expect(r).toEqual({ tracked: 3, updated: 2, cancelled: 0, vanished: 0, cancelSkipped: false });
      expect(tx.installment.updateMany).toHaveBeenCalledWith({
        where: { id: 'inst-a', status: 'PENDING', deletedAt: null },
        data: { amount: 750, dueDate: new Date('2026-12-10') },
      });
      expect(tx.installment.updateMany).toHaveBeenCalledWith({
        where: { id: 'inst-b', status: 'PENDING', deletedAt: null },
        data: { amount: 500, dueDate: new Date('2026-12-15') },
      });
      expect(tx.financialTitle.update).toHaveBeenCalledWith({ where: { id: 'title-1' }, data: { totalAmount: 750 } });
    });

    it('parcela que saiu da origem é cancelada; paga ou em inadimplentes não', async () => {
      const acompanhadas = [futura('fica', 100), futura('sumiu', 100), futura('paga', 100), futura('vencida', 100)];
      // Muitas acompanhadas para não acionar a trava de 10%.
      for (let i = 0; i < 20; i++) acompanhadas.push(futura(`ok${i}`, 100));
      const { repo, tx } = montar(acompanhadas);

      const r = await repo.reconcileUpcomingWithSource(
        'bigquery_inadimplentes',
        {
          open: [open('fica', 100), ...Array.from({ length: 20 }, (_, i) => open(`ok${i}`, 100))],
          paidIds: ['paga'],
          overdueIds: ['vencida'],
        },
        { today },
      );

      expect(r).toMatchObject({ cancelled: 1, vanished: 1, updated: 0, cancelSkipped: false });
      expect(tx.installment.updateMany).toHaveBeenCalledTimes(1);
      expect(tx.installment.updateMany).toHaveBeenCalledWith({
        where: { id: 'inst-sumiu', status: 'PENDING', deletedAt: null },
        data: { status: 'CANCELLED' },
      });
    });

    it('trava: se mais de 10% sumir de uma vez, é falha da origem e nada é cancelado', async () => {
      const { repo, tx } = montar([futura('a', 100), futura('b', 100), futura('c', 100)]);

      const r = await repo.reconcileUpcomingWithSource(
        'bigquery_inadimplentes',
        { open: [open('a', 100)], paidIds: [], overdueIds: [] },
        { today },
      );

      expect(r).toMatchObject({ cancelled: 0, vanished: 2, cancelSkipped: true });
      expect(tx.installment.updateMany).not.toHaveBeenCalled();
    });

    it('origem vazia: não consulta nem altera nada', async () => {
      const { repo, db } = montar([futura('a', 100)]);

      const r = await repo.reconcileUpcomingWithSource('bigquery_inadimplentes', { open: [], paidIds: [], overdueIds: [] }, { today });

      expect(r.cancelSkipped).toBe(true);
      expect(db.syncSourceRecord.findMany).not.toHaveBeenCalled();
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('valor ausente na origem não zera a parcela', async () => {
      const { repo, db } = montar([futura('a', 100)]);

      const r = await repo.reconcileUpcomingWithSource(
        'bigquery_inadimplentes',
        { open: [open('a', null)], paidIds: [], overdueIds: [] },
        { today },
      );

      expect(r.updated).toBe(0);
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('parcela que mudou de status no meio do caminho (negociada) não conta como alterada', async () => {
      const { repo, tx } = montar([futura('a', 100)]);
      tx.installment.updateMany.mockResolvedValue({ count: 0 });

      const r = await repo.reconcileUpcomingWithSource(
        'bigquery_inadimplentes',
        { open: [open('a', 200)], paidIds: [], overdueIds: [] },
        { today },
      );

      expect(r.updated).toBe(0);
      expect(tx.financialTitle.update).not.toHaveBeenCalled();
    });
  });

  describe('reconcileOverdueWithSource (vencida que some ou muda no Financeiro, 17/12/2026)', () => {
    const today = new Date('2026-12-17T12:00:00Z');
    const venc = (externalId: string, dueDate = '2026-11-17', id = `inst-${externalId}`) => ({
      externalId, id, financialTitleId: 'title-1', customerId: 'aluno-1', amount: 598, dueDate: new Date(dueDate),
      status: 'OVERDUE', titleStatus: 'OPEN', locked: false,
    });
    // Vencidas que continuam iguais, para o "sumiu" não passar da trava de 5%.
    const base = Array.from({ length: 40 }, (_, i) => venc(`ok${i}`));
    function montar(linhas: any[], cobertasNoMeio: string[] = [], rastro = [{ customerId: 'aluno-1', externalId: 'ok0' }]) {
      const tx = {
        installment: {
          updateMany: jest.fn(async ({ where }: any) => ({ count: cobertasNoMeio.includes(where.id) ? 0 : 1 })),
          aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 100 } }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        financialTitle: { update: jest.fn(), findUnique: jest.fn().mockResolvedValue(null) },
        syncSourceRecord: { createMany: jest.fn() },
        $queryRaw: jest.fn(async (_s: any, ...v: any[]) =>
          (v.find(Array.isArray) as string[]).filter((id) => !cobertasNoMeio.includes(id)).map((id) => ({ id })),
        ),
      };
      const db = { $queryRaw: jest.fn().mockResolvedValue(rastro), $transaction: jest.fn(async (fn: any) => fn(tx)) };
      const real = new SyncSourceRecordsRepository(db as unknown as PrismaService);
      // Todas as chamadas abaixo usam a mesma lista de acompanhadas.
      const repo = {
        reconcileOverdueWithSource: (s: string, origemAtual: any, run: string, o: any) =>
          real.reconcileOverdueWithSource(s, [...base, ...linhas], origemAtual, run, o),
      };
      return { repo, db, tx };
    }
    const origem = (o: any = {}) => ({
      open: [{ externalId: 'x', amount: 1, dueDate: '2027-01-01' }, ...(o.open ?? [])],
      paidIds: ['y', ...(o.paidIds ?? [])],
      overdueIds: [...base.map((b) => b.externalId), ...(o.overdueIds ?? [])],
    });

    it('sumiu das duas tabelas: cancela e guarda os valores anteriores no ledger', async () => {
      const { repo, tx } = montar([venc('sumiu'), venc('paga'), venc('soEmInadimplentes')]);
      const r = await repo.reconcileOverdueWithSource('bq', origem({ paidIds: ['paga'], overdueIds: ['soEmInadimplentes'] }), 'run-1', { today });

      expect(r).toEqual({ tracked: 43, rescheduled: 0, cancelled: 1, vanished: 1, withoutTrace: 0, cancelSkipped: false });
      expect(tx.$queryRaw.mock.calls[0]).toContainEqual(['inst-sumiu']);
      expect(tx.syncSourceRecord.createMany.mock.calls[0][0].data).toEqual([
        expect.objectContaining({
          externalId: 'sumiu', action: 'UPDATED', errorMessage: expect.stringContaining('saiu do Financeiro'),
          rawPayload: expect.objectContaining({ previousAmount: 598, previousDueDate: '2026-11-17' }),
        }),
      ]);
    });

    it('caso real (509379): vencimento foi para a frente → volta a PENDING; para outra data passada → segue OVERDUE', async () => {
      const { repo, tx } = montar([venc('cartao'), venc('passada')]);
      const r = await repo.reconcileOverdueWithSource('bq', origem({ open: [
        { externalId: 'cartao', amount: 598, dueDate: '2027-01-02' },
        { externalId: 'passada', amount: 700, dueDate: '2026-12-01' },
      ] }), 'run-1', { today });

      expect(r).toMatchObject({ rescheduled: 2, cancelled: 0 });
      const dados = tx.installment.updateMany.mock.calls.map(([c]: any) => [c.where.id, c.data]);
      expect(dados).toEqual([
        ['inst-cartao', { amount: 598, dueDate: new Date('2027-01-02'), status: 'PENDING' }],
        ['inst-passada', { amount: 700, dueDate: new Date('2026-12-01'), status: 'OVERDUE' }],
      ]);
    });

    it('mesma data com outro valor: não mexe', async () => {
      const { repo, db } = montar([venc('a')]);
      await repo.reconcileOverdueWithSource('bq', origem({ open: [{ externalId: 'a', amount: 900, dueDate: '2026-11-17' }] }), 'run-1', { today });
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('parcela com dois registros de origem só sumiu se os dois sumiram', async () => {
      const { repo } = montar([venc('a', '2026-11-17', 'dupla'), venc('b', '2026-11-17', 'dupla')]);
      expect(await repo.reconcileOverdueWithSource('bq', origem({ paidIds: ['b'] }), 'run-1', { today })).toMatchObject({ vanished: 0 });
    });

    it('só olha vencida livre, em título aberto', async () => {
      const fora = [{ status: 'PENDING', dueDate: new Date('2026-12-17') }, { status: 'PAID' }, { locked: true }, { titleStatus: 'IN_NEGOTIATION' }, { titleStatus: 'WRITTEN_OFF' }];
      const { repo } = montar(fora.map((o, i) => ({ ...venc(`fora${i}`), ...o })));
      expect(await repo.reconcileOverdueWithSource('bq', origem(), 'run-1', { today })).toMatchObject({ tracked: 40, vanished: 0 });
    });

    it('a vencer com a data já passada que sumiu da origem também é cancelada (18/12/2026)', async () => {
      const { repo, tx } = montar([{ ...venc('presa'), status: 'PENDING' }]);
      expect(await repo.reconcileOverdueWithSource('bq', origem(), 'run-1', { today })).toMatchObject({ vanished: 1, cancelled: 1 });
      expect(tx.$queryRaw.mock.calls[0]).toContainEqual(['inst-presa']);
    });

    it('a vencer com a data já passada que mudou de data na origem: reagenda conferindo o status que tinha', async () => {
      const { repo, tx } = montar([{ ...venc('presa'), status: 'PENDING' }]);
      await repo.reconcileOverdueWithSource('bq', origem({ open: [{ externalId: 'presa', amount: 598, dueDate: '2027-01-10' }] }), 'run-1', { today });
      expect(tx.installment.updateMany.mock.calls[0][0]).toMatchObject({
        where: { id: 'inst-presa', status: 'PENDING' },
        data: { status: 'PENDING', dueDate: new Date('2027-01-10') },
      });
    });

    it('aluno sem mais nenhuma parcela na origem: não cancela, só conta', async () => {
      const { repo, db } = montar([venc('sumiu')], [], [{ customerId: 'aluno-1', externalId: 'sumiu' }]);
      expect(await repo.reconcileOverdueWithSource('bq', origem(), 'run-1', { today })).toMatchObject({ vanished: 1, withoutTrace: 1, cancelled: 0 });
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('trava: mais de 5% sumindo de uma vez não cancela nada', async () => {
      const { repo, db } = montar([venc('a'), venc('b'), venc('c')]);
      expect(await repo.reconcileOverdueWithSource('bq', origem(), 'run-1', { today })).toMatchObject({ vanished: 3, cancelled: 0, cancelSkipped: true });
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it.each(['open', 'paidIds', 'overdueIds'])('lista %s vazia é falha de carga: nem consulta', async (lista) => {
      const { repo, db } = montar([venc('a')]);
      expect((await repo.reconcileOverdueWithSource('bq', { ...origem(), [lista]: [] }, 'run-1', { today })).cancelSkipped).toBe(true);
      expect(db.$queryRaw).not.toHaveBeenCalled();
    });

    it('negociação criada no meio do caminho vence: não conta nem vai para o ledger', async () => {
      const { repo, tx } = montar([venc('sumiu')], ['inst-sumiu']);
      expect(await repo.reconcileOverdueWithSource('bq', origem(), 'run-1', { today })).toMatchObject({ vanished: 1, cancelled: 0 });
      expect(tx.syncSourceRecord.createMany).not.toHaveBeenCalled();
    });
  });

  describe('findByRun', () => {
    it('busca registros ERROR por padrão, paginados', async () => {
      prisma.syncSourceRecord.findMany.mockResolvedValue([{ id: 'rec-1', action: 'ERROR' }]);
      prisma.syncSourceRecord.count.mockResolvedValue(1);

      const result = await repository.findByRun('run-1');

      expect(prisma.syncSourceRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { syncRunId: 'run-1', action: 'ERROR' }, skip: 0, take: 25 }),
      );
      expect(result).toEqual({ data: [{ id: 'rec-1', action: 'ERROR' }], total: 1, page: 1, limit: 25 });
    });

    it('aceita uma action diferente e pagina corretamente', async () => {
      prisma.syncSourceRecord.findMany.mockResolvedValue([]);
      prisma.syncSourceRecord.count.mockResolvedValue(0);

      await repository.findByRun('run-1', { action: 'CREATED', page: 2, limit: 10 });

      expect(prisma.syncSourceRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { syncRunId: 'run-1', action: 'CREATED' },
          skip: 10,
          take: 10,
        }),
      );
    });
  });

  describe('reopenUnpaidAtSource (baixa desfeita no Financeiro, 07/12/2026)', () => {
    const hoje = new Date('2026-12-07T12:00:00Z');
    function montar(pagas: Array<{ externalId: string; id: string; amount: number; dueDate: string }>) {
      const updateMany = jest.fn(async () => ({ count: 1 }));
      const createMany = jest.fn(async () => ({ count: 0 }));
      const tx = {
        installment: { updateMany, findMany: jest.fn().mockResolvedValue([]) },
        financialTitle: { update: jest.fn(), findUnique: jest.fn().mockResolvedValue(null) },
        syncSourceRecord: { createMany },
      };
      const db = {
        syncSourceRecord: {
          findMany: jest.fn(async ({ where }: any) =>
            pagas
              .filter((a) => where.externalId.in.includes(a.externalId))
              .map((a) => ({ externalId: a.externalId, installment: { id: a.id, amount: a.amount, dueDate: new Date(a.dueDate), financialTitleId: 'title-1' } })),
          ),
        },
        $transaction: jest.fn(async (fn: any) => fn(tx)),
      };
      return { repo: new SyncSourceRecordsRepository(db as unknown as PrismaService), db, updateMany, createMany };
    }

    it('caso real (509379): paga aqui, em aberto lá com o mesmo valor → reabre como vencida e grava o motivo', async () => {
      const { repo, db, updateMany, createMany } = montar([{ externalId: '509379', id: 'parcela', amount: 1031.84, dueDate: '2026-11-17' }]);

      const r = await repo.reopenUnpaidAtSource('bigquery_inadimplentes', [{ externalId: '509379', amount: 1031.84, dueDate: '2026-11-17' }], 'run-1', { today: hoje });

      expect(r).toEqual({ reopened: 1, candidates: 1, amountMismatch: 0, reopenSkipped: false });
      // A consulta exclui parcela com negociação do TradeScore ou comprovante validado.
      const [{ where }] = (db.syncSourceRecord.findMany.mock.calls[0] as any[]);
      expect(where.installment).toEqual(expect.objectContaining({
        status: 'PAID',
        negotiationCoverage: { none: {} },
        receipts: { none: { status: 'VALIDATED', deletedAt: null } },
      }));
      expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: 'parcela', status: 'PAID', negotiationCoverage: { none: {} } }),
        data: { status: 'OVERDUE', paidAt: null, paidAmount: null },
      }));
      const [{ data }] = (createMany.mock.calls[0] as any[]);
      expect(data[0]).toEqual(expect.objectContaining({ externalId: '509379', action: 'UPDATED', errorMessage: expect.stringContaining('baixa desfeita') }));
    });

    it('com a lista do começo da carga: não volta ao ledger e só considera paga e livre', async () => {
      const { repo, db, updateMany } = montar([]);
      const base = { financialTitleId: 't', customerId: 'c', amount: 100, dueDate: new Date('2026-11-01'), status: 'PAID', titleStatus: 'PAID', locked: false };
      const tracked = [
        { ...base, externalId: 'a', id: 'reabre' },
        { ...base, externalId: 'b', id: 'coberta', locked: true },
        { ...base, externalId: 'c', id: 'vencida', status: 'OVERDUE' },
        { ...base, externalId: 'd', id: 'paga-la' },
      ];
      const r = await repo.reopenUnpaidAtSource('bq', ['a', 'b', 'c'].map((externalId) => ({ externalId, amount: 100, dueDate: '2026-11-01' })), 'run-1', { today: hoje, tracked });
      expect(r).toMatchObject({ reopened: 1, candidates: 1 });
      expect(db.syncSourceRecord.findMany).not.toHaveBeenCalled();
      expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'reabre', status: 'PAID' }) }));
    });

    it('a vencer volta como PENDING', async () => {
      const { repo, updateMany } = montar([{ externalId: 'a', id: 'i1', amount: 100, dueDate: '2027-01-25' }]);
      await repo.reopenUnpaidAtSource('bigquery_inadimplentes', [{ externalId: 'a', amount: 100, dueDate: '2027-01-25' }], 'run-1', { today: hoje });
      expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'PENDING', paidAt: null, paidAmount: null } }));
    });

    it('valor diferente na origem: não reabre, só conta', async () => {
      const { repo, updateMany } = montar([{ externalId: 'a', id: 'i1', amount: 100, dueDate: '2026-11-01' }]);
      const r = await repo.reopenUnpaidAtSource('bigquery_inadimplentes', [{ externalId: 'a', amount: 80, dueDate: '2026-11-01' }], 'run-1', { today: hoje });
      expect(r).toEqual({ reopened: 0, candidates: 0, amountMismatch: 1, reopenSkipped: false });
      expect(updateMany).not.toHaveBeenCalled();
    });

    it(`trava: mais de ${MAX_REOPEN_PER_RUN} de uma vez é carga quebrada — nada é reaberto`, async () => {
      const muitas = Array.from({ length: MAX_REOPEN_PER_RUN + 1 }, (_, i) => ({ externalId: `e${i}`, id: `i${i}`, amount: 10, dueDate: '2026-11-01' }));
      const { repo, db, updateMany } = montar(muitas);
      const r = await repo.reopenUnpaidAtSource('bigquery_inadimplentes', muitas.map((m) => ({ externalId: m.externalId, amount: 10, dueDate: m.dueDate })), 'run-1', { today: hoje });
      expect(r.reopenSkipped).toBe(true);
      expect(r.candidates).toBe(MAX_REOPEN_PER_RUN + 1);
      expect(updateMany).not.toHaveBeenCalled();
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('origem sem nenhuma linha em aberto é falha de carga: nem consulta', async () => {
      const { repo, db } = montar([]);
      expect((await repo.reopenUnpaidAtSource('bigquery_inadimplentes', [], 'run-1')).reopenSkipped).toBe(true);
      expect(db.syncSourceRecord.findMany).not.toHaveBeenCalled();
    });
  });
});
