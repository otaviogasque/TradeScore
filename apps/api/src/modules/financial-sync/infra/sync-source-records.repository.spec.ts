import { SyncSourceRecordsRepository } from './sync-source-records.repository';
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

    it('valor ausente na origem nunca baixa; diferença de centavo também não', async () => {
      const { repo, queryRaw } = montar([
        { externalId: 'sem-valor', id: 'i1', amount: 100 },
        { externalId: 'centavo', id: 'i2', amount: 100 },
        { externalId: 'float', id: 'i3', amount: 0.3 },
      ]);

      const result = await repo.markPaidAtSource('bigquery_inadimplentes', [
        { externalId: 'sem-valor', amount: null },
        { externalId: 'centavo', amount: 100.01 },
        { externalId: 'float', amount: 0.1 + 0.2 }, // 0.30000000000000004 — bate ao centavo
      ]);

      expect(result).toEqual({ paid: 1, amountMismatch: 2 });
      expect(idsBaixados(queryRaw)).toEqual(['i3']);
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
});
