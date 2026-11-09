import { ConflictException } from '@nestjs/common';
import { RunFinancialSyncUseCase } from './run-financial-sync.use-case';
import { BigQueryInadimplentesAdapter } from '../infra/bigquery-inadimplentes.adapter';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { SyncSourceRecordsRepository } from '../infra/sync-source-records.repository';
import { SyncLockRepository } from '../infra/sync-lock.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { FinancialTitlesRepository } from '../../financial-titles/infra/financial-titles.repository';
import { InadimplenteSourceRow } from '../domain/inadimplente-source-row';
import { NotificationsService } from '../../notifications/application/notifications.service';

/** Todos os registros gravados no ledger, somando todas as chamadas a createMany. */
const todoLedger = (repo: Partial<SyncSourceRecordsRepository>) =>
  (repo.createMany as jest.Mock).mock.calls.flatMap((c) => c[0]);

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
    totalInstallments: '2',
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

// externalId nas expectativas abaixo e o `id` da BigQuery (r1, r2...), nao o
// realId ('mysql-N'), desde 21/09/2026: o real_id e regenerado a cada recarga
// do ETL e nao serve como chave de idempotencia. As fixtures mantem os dois
// campos preenchidos de proposito — e o caso em que o id tem de vencer.
describe('RunFinancialSyncUseCase', () => {
  let adapter: Partial<BigQueryInadimplentesAdapter>;
  let syncRunsRepository: Partial<SyncRunsRepository>;
  let syncSourceRecordsRepository: Partial<SyncSourceRecordsRepository>;
  let customersRepository: Partial<CustomersRepository>;
  let financialTitlesRepository: Partial<FinancialTitlesRepository>;
  let syncLockRepository: Partial<SyncLockRepository>;
  let notifications: { notifyManagers: jest.Mock };
  let useCase: RunFinancialSyncUseCase;

  beforeEach(() => {
    adapter = {
      fetchAll: jest.fn().mockResolvedValue([]),
      fetchUpcomingForDebtors: jest.fn().mockResolvedValue({ upcoming: [], paidHistory: [] }),
      fetchPaidAtSource: jest.fn().mockResolvedValue([]),
    };
    syncRunsRepository = {
      findRunning: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'run-1' }),
      finish: jest.fn().mockResolvedValue({ id: 'run-1', status: 'COMPLETED' }),
      findById: jest.fn().mockResolvedValue(null),
    };
    syncSourceRecordsRepository = {
      findCreatedExternalIds: jest.fn().mockResolvedValue(new Set()),
      findFinancialTitleIdsByGroupKeys: jest.fn().mockResolvedValue(new Map()),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      promotePendingToOverdue: jest.fn().mockResolvedValue(0),
      markPaidAtSource: jest.fn().mockResolvedValue({ paid: 0, amountMismatch: 0 }),
    };
    syncLockRepository = {
      tryAcquire: jest.fn().mockResolvedValue(true),
      attach: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      // Por padrao a trava de outra execucao e RECENTE: nao pode ser tomada.
      findLock: jest.fn().mockResolvedValue({ id: 'financial-sync', syncRunId: 'run-viva', lockedAt: new Date() }),
      releaseIfOlderThan: jest.fn().mockResolvedValue(false),
    };
    notifications = { notifyManagers: jest.fn().mockResolvedValue(undefined) };
    customersRepository = {
      findByIdentity: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'cst-1', name: 'João Silva' }),
    };
    financialTitlesRepository = {
      create: jest.fn().mockResolvedValue({
        id: 'title-1',
        installments: [
          { id: 'inst-1', sequenceNumber: 1, dueDate: new Date('2026-08-01') },
          { id: 'inst-2', sequenceNumber: 2, dueDate: new Date('2026-08-01') },
        ],
      }),
      addInstallments: jest
        .fn()
        .mockResolvedValue([{ id: 'inst-3', sequenceNumber: 3, dueDate: new Date('2026-08-01') }]),
      markWrittenOff: jest.fn().mockResolvedValue({}),
    };

    useCase = new RunFinancialSyncUseCase(
      adapter as BigQueryInadimplentesAdapter,
      syncRunsRepository as SyncRunsRepository,
      syncSourceRecordsRepository as SyncSourceRecordsRepository,
      customersRepository as CustomersRepository,
      financialTitlesRepository as FinancialTitlesRepository,
      syncLockRepository as SyncLockRepository,
      notifications as unknown as NotificationsService,
    );
  });

  it('lança ConflictException quando o lock já está adquirido, sem criar um novo SyncRun', async () => {
    (syncLockRepository.tryAcquire as jest.Mock).mockResolvedValue(false);
    (syncRunsRepository.findRunning as jest.Mock).mockResolvedValue({
      id: 'run-0',
      startedAt: new Date(),
    });

    await expect(useCase.execute('DAILY_INCREMENTAL')).rejects.toThrow(ConflictException);
    expect(syncRunsRepository.create).not.toHaveBeenCalled();
    expect(syncLockRepository.attach).not.toHaveBeenCalled();
  });

  it('adquire o lock, anexa o syncRunId e libera o lock ao concluir com sucesso', async () => {
    await useCase.execute('DAILY_INCREMENTAL');

    expect(syncLockRepository.tryAcquire).toHaveBeenCalled();
    expect(syncLockRepository.attach).toHaveBeenCalledWith('run-1');
    expect(syncLockRepository.release).toHaveBeenCalled();
  });

  it('libera o lock mesmo quando a sincronização falha', async () => {
    (adapter.fetchAll as jest.Mock).mockRejectedValue(new Error('BigQuery indisponível'));

    await expect(useCase.execute('DAILY_INCREMENTAL')).rejects.toThrow('BigQuery indisponível');

    expect(syncLockRepository.release).toHaveBeenCalled();
  });

  it('libera o lock quando a criação do SyncRun falha logo após adquirir o lock', async () => {
    (syncRunsRepository.create as jest.Mock).mockRejectedValue(new Error('Erro de conexão com o banco'));

    await expect(useCase.execute('DAILY_INCREMENTAL')).rejects.toThrow('Erro de conexão com o banco');

    expect(syncLockRepository.release).toHaveBeenCalled();
    expect(syncLockRepository.attach).not.toHaveBeenCalled();
  });

  it('cria customer + título novo quando o grupo nunca foi visto', async () => {
    (adapter.fetchAll as jest.Mock).mockResolvedValue([
      makeRow({ id: 'r1', realId: 'mysql-1', installmentNumber: '1' }),
      makeRow({ id: 'r2', realId: 'mysql-2', installmentNumber: '2' }),
    ]);

    const result = await useCase.execute('INITIAL_LOAD');

    expect(customersRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'João Silva', email: 'joao@example.com' }),
    );
    expect(financialTitlesRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'cst-1', totalInstallments: 2 }),
    );
    expect(syncSourceRecordsRepository.createMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ action: 'CREATED', externalId: 'r1', installmentId: 'inst-1' }),
        expect.objectContaining({ action: 'CREATED', externalId: 'r2', installmentId: 'inst-2' }),
      ]),
    );
    expect(syncRunsRepository.finish).toHaveBeenCalledWith(
      'run-1',
      expect.objectContaining({ status: 'COMPLETED', createdCount: 2, skippedCount: 0, errorCount: 0 }),
    );
    expect(result.status).toBe('concluido');
  });

  // "Produto" (FinancialTitle.description) é de preenchimento MANUAL — informado na
  // criação do inadimplente. O sync não pode escrever nele: a origem manda nome de
  // cliente em `descricao`, e persistir isso enchia o filtro "Produto" da listagem
  // com milhares de nomes de pessoa (86% dos 9301 títulos eram o nome do cliente).
  // Este teste existe para impedir que o mapeamento volte por descuido.
  it('NÃO persiste description no título — Produto é manual, e a origem manda nome de cliente ali', async () => {
    (adapter.fetchAll as jest.Mock).mockResolvedValue([
      makeRow({ id: 'r1', realId: 'mysql-1', installmentNumber: '1', description: 'João Silva' }),
    ]);

    await useCase.execute('INITIAL_LOAD');

    const payload = (financialTitlesRepository.create as jest.Mock).mock.calls[0][0];
    expect(payload.description).toBeUndefined();
    // O que a origem tem de mais próximo de produto continua chegando.
    expect(payload.costCenter).toBe('Vendas');
  });

  it('reaproveita customer existente via findByIdentity em vez de criar duplicado', async () => {
    (customersRepository.findByIdentity as jest.Mock).mockResolvedValue({ id: 'cst-existente' });
    (adapter.fetchAll as jest.Mock).mockResolvedValue([makeRow({ id: 'r1' })]);

    await useCase.execute('INITIAL_LOAD');

    expect(customersRepository.create).not.toHaveBeenCalled();
    expect(financialTitlesRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'cst-existente' }),
    );
  });

  /**
   * Parcela ja sincronizada so conta, sem gravar ledger. Ate 24/09/2026 cada uma
   * virava um SKIPPED_EXISTING com o payload inteiro — 89 mil linhas por dia
   * que ninguem lia e que empurravam o sync para fora dos 300 s da Vercel.
   */
  it('pula linhas ja processadas contando, sem gravar SKIPPED_EXISTING', async () => {
    (syncSourceRecordsRepository.findCreatedExternalIds as jest.Mock).mockResolvedValue(
      new Set(['r1']),
    );
    (adapter.fetchAll as jest.Mock).mockResolvedValue([makeRow({ id: 'r1', realId: 'mysql-1' })]);

    await useCase.execute('DAILY_INCREMENTAL');

    expect(financialTitlesRepository.create).not.toHaveBeenCalled();
    expect(todoLedger(syncSourceRecordsRepository).some((r: any) => r.action === 'SKIPPED_EXISTING')).toBe(false);
    expect(syncRunsRepository.finish).toHaveBeenCalledWith(
      'run-1',
      expect.objectContaining({ skippedCount: 1, createdCount: 0 }),
    );
  });

  it('anexa parcelas novas a um título já existente para o mesmo groupKey', async () => {
    (syncSourceRecordsRepository.findFinancialTitleIdsByGroupKeys as jest.Mock).mockImplementation(
      async (_source: string, groupKeys: string[]) => {
        const map = new Map<string, string>();
        map.set(groupKeys[0], 'title-existente');
        return map;
      },
    );
    (adapter.fetchAll as jest.Mock).mockResolvedValue([makeRow({ id: 'r3', realId: 'mysql-3', installmentNumber: '3' })]);

    await useCase.execute('DAILY_INCREMENTAL');

    expect(financialTitlesRepository.create).not.toHaveBeenCalled();
    expect(financialTitlesRepository.addInstallments).toHaveBeenCalledWith(
      'title-existente',
      expect.arrayContaining([expect.objectContaining({ sequenceNumber: 3 })]),
    );
    expect(syncSourceRecordsRepository.createMany).toHaveBeenCalledWith([
      expect.objectContaining({
        action: 'CREATED',
        financialTitleId: 'title-existente',
        installmentId: 'inst-3',
      }),
    ]);
  });

  it('correlaciona corretamente parcelas não numeradas (mesmo sequenceNumber=0) por dueDate, sem colapsar nem trocar externalId no ledger', async () => {
    (adapter.fetchAll as jest.Mock).mockResolvedValue([
      makeRow({
        id: 'r1',
        realId: 'mysql-1',
        installmentNumber: '0',
        totalInstallments: '0',
        dueDate: '2026-01-10',
      }),
      makeRow({
        id: 'r2',
        realId: 'mysql-2',
        installmentNumber: '0',
        totalInstallments: '0',
        dueDate: '2026-02-10',
      }),
    ]);
    // Repositório devolve em ordem diferente da entrada para garantir que a
    // correlação não depende de posição no array, só de sequenceNumber+dueDate.
    (financialTitlesRepository.create as jest.Mock).mockResolvedValue({
      id: 'title-1',
      installments: [
        { id: 'inst-fev', sequenceNumber: 0, dueDate: new Date('2026-02-10') },
        { id: 'inst-jan', sequenceNumber: 0, dueDate: new Date('2026-01-10') },
      ],
    });

    await useCase.execute('INITIAL_LOAD');

    expect(syncSourceRecordsRepository.createMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ action: 'CREATED', externalId: 'r1', installmentId: 'inst-jan' }),
        expect.objectContaining({ action: 'CREATED', externalId: 'r2', installmentId: 'inst-fev' }),
      ]),
    );
  });

  it('marca isWrittenOff no título quando eh_distrato=1 em qualquer linha do grupo', async () => {
    (adapter.fetchAll as jest.Mock).mockResolvedValue([makeRow({ id: 'r1', isWrittenOff: 1 })]);

    await useCase.execute('INITIAL_LOAD');

    expect(financialTitlesRepository.markWrittenOff).toHaveBeenCalledWith('title-1');
  });

  it('registra linhas rejeitadas como ERROR no ledger sem interromper o restante', async () => {
    (adapter.fetchAll as jest.Mock).mockResolvedValue([
      makeRow({ id: 'r1', realId: 'mysql-1', dueDate: null }),
      makeRow({ id: 'r2', realId: 'mysql-2', installmentNumber: '1' }),
    ]);

    await useCase.execute('INITIAL_LOAD');

    expect(syncSourceRecordsRepository.createMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ action: 'ERROR', externalId: 'r1' }),
      ]),
    );
  });

  it('marca o SyncRun como FAILED e propaga o erro quando o adapter falha', async () => {
    (adapter.fetchAll as jest.Mock).mockRejectedValue(new Error('BigQuery indisponível'));

    await expect(useCase.execute('DAILY_INCREMENTAL')).rejects.toThrow('BigQuery indisponível');

    expect(syncRunsRepository.finish).toHaveBeenCalledWith(
      'run-1',
      expect.objectContaining({ status: 'FAILED', errorMessage: 'BigQuery indisponível' }),
    );
  });

  // Regressao do bug que produziu 178 parcelas duplicadas em duas cargas: a
  // origem tem grupos com varias linhas DISTINTAS (id diferente) e conteudo de
  // negocio identico — mesmo vencimento, parcela=0, mesmo valor. Caso real:
  // ids 20318..20322 do cliente Ronaldo Lessa da Silva, todos 2019-05-31.
  // A correlacao por Map colapsava as cinco na chave `0|<data>`, so o ultimo
  // draft sobrevivia, e os outros quatro externalId nunca eram gravados como
  // CREATED — logo pareciam novos na recarga seguinte, indefinidamente.
  it('registra UM externalId por parcela quando varias linhas da origem colidem em sequencia+vencimento', async () => {
    const mesmoVencimento = '2019-05-31';
    (adapter.fetchAll as jest.Mock).mockResolvedValue([
      makeRow({ id: '20318', realId: '23419', installmentNumber: '0', totalInstallments: '0', dueDate: mesmoVencimento }),
      makeRow({ id: '20319', realId: '23420', installmentNumber: '0', totalInstallments: '0', dueDate: mesmoVencimento }),
      makeRow({ id: '20320', realId: '23421', installmentNumber: '0', totalInstallments: '0', dueDate: mesmoVencimento }),
    ]);
    (financialTitlesRepository.create as jest.Mock).mockResolvedValue({
      id: 'title-1',
      installments: [
        { id: 'inst-a', sequenceNumber: 0, dueDate: new Date(mesmoVencimento) },
        { id: 'inst-b', sequenceNumber: 0, dueDate: new Date(mesmoVencimento) },
        { id: 'inst-c', sequenceNumber: 0, dueDate: new Date(mesmoVencimento) },
      ],
    });

    await useCase.execute('INITIAL_LOAD');

    const registros = todoLedger(syncSourceRecordsRepository).filter((r: any) => r.action === 'CREATED');

    // Tres parcelas, tres externalId distintos, tres installmentId distintos.
    expect(registros).toHaveLength(3);
    expect(new Set(registros.map((r: any) => r.externalId))).toEqual(new Set(['20318', '20319', '20320']));
    expect(new Set(registros.map((r: any) => r.installmentId))).toEqual(new Set(['inst-a', 'inst-b', 'inst-c']));
  });

  it('pareia 1 para 1 tambem ao anexar parcelas a um titulo existente', async () => {
    const mesmoVencimento = '2020-03-10';
    // Stub que responde para QUALQUER groupKey: o objetivo aqui e exercitar o
    // caminho de anexacao, nao reproduzir a chave que a estrategia calcula
    // (chutar a chave foi o que fez a primeira versao deste teste falhar).
    (syncSourceRecordsRepository.findFinancialTitleIdsByGroupKeys as jest.Mock).mockResolvedValue({
      get: () => 'title-existente',
    });
    (adapter.fetchAll as jest.Mock).mockResolvedValue([
      makeRow({ id: '900', realId: 'r900', installmentNumber: '0', totalInstallments: '0', dueDate: mesmoVencimento, email: null, phone: null }),
      makeRow({ id: '901', realId: 'r901', installmentNumber: '0', totalInstallments: '0', dueDate: mesmoVencimento, email: null, phone: null }),
    ]);
    (financialTitlesRepository.addInstallments as jest.Mock).mockResolvedValue([
      { id: 'inst-x', sequenceNumber: 0, dueDate: new Date(mesmoVencimento) },
      { id: 'inst-y', sequenceNumber: 0, dueDate: new Date(mesmoVencimento) },
    ]);

    await useCase.execute('INITIAL_LOAD');

    const registros = todoLedger(syncSourceRecordsRepository).filter((r: any) => r.action === 'CREATED');

    expect(new Set(registros.map((r: any) => r.externalId))).toEqual(new Set(['900', '901']));
    expect(new Set(registros.map((r: any) => r.installmentId))).toEqual(new Set(['inst-x', 'inst-y']));
  });

  /**
   * A correcao de durabilidade. O ledger inteiro ficava em memoria e so era
   * gravado no fim: se a funcao morresse no meio, parcelas gravadas ficavam sem
   * registro e a execucao seguinte as criava DE NOVO.
   */
  it('grava o ledger de cada grupo antes de processar o proximo', async () => {
    (adapter.fetchAll as jest.Mock).mockResolvedValue([
      makeRow({ id: 'a1', customerName: 'Cliente A', email: 'a@x.com', phone: null }),
      makeRow({ id: 'b1', customerName: 'Cliente B', email: 'b@x.com', phone: null }),
    ]);
    (financialTitlesRepository.create as jest.Mock)
      .mockResolvedValueOnce({ id: 'title-a', installments: [{ id: 'inst-a', sequenceNumber: 1, dueDate: new Date('2026-08-01') }] })
      .mockRejectedValueOnce(new Error('funcao morreu aqui'));

    await expect(useCase.execute('DAILY_INCREMENTAL')).rejects.toThrow('funcao morreu aqui');

    // O grupo A foi gravado E registrado antes do B quebrar: a proxima execucao
    // o reconhece como ja criado em vez de duplicar.
    const criados = todoLedger(syncSourceRecordsRepository).filter((r: any) => r.action === 'CREATED');
    expect(criados).toEqual([expect.objectContaining({ externalId: 'a1', installmentId: 'inst-a' })]);
  });

  describe('trava abandonada', () => {
    const travaDeHa = (minutos: number) => ({
      id: 'financial-sync',
      syncRunId: 'run-morta',
      lockedAt: new Date(Date.now() - minutos * 60_000),
    });

    beforeEach(() => {
      (syncLockRepository.tryAcquire as jest.Mock).mockReset().mockResolvedValueOnce(false).mockResolvedValue(true);
    });

    /**
     * Regressao de 22/09/2026: a funcao morreu sem liberar a trava e os crons
     * de 23 e 24/09 foram recusados em silencio — 804 parcelas nao entraram.
     */
    it('recupera trava mais velha que 30 min, encerra a execucao morta e segue', async () => {
      (syncLockRepository.findLock as jest.Mock).mockResolvedValue(travaDeHa(45));
      (syncLockRepository.releaseIfOlderThan as jest.Mock).mockResolvedValue(true);
      (syncRunsRepository.findById as jest.Mock).mockResolvedValue({ id: 'run-morta', status: 'RUNNING' });

      await useCase.execute('DAILY_INCREMENTAL');

      expect(syncRunsRepository.finish).toHaveBeenCalledWith('run-morta', expect.objectContaining({ status: 'FAILED' }));
      expect(syncRunsRepository.create).toHaveBeenCalled();
      expect(notifications.notifyManagers).toHaveBeenCalledWith(
        'WARNING', expect.stringMatching(/recuperada/i), expect.any(String), ['ADMIN', 'DEV'], expect.any(String),
      );
    });

    // Execucao viva de verdade (cron + disparo manual ao mesmo tempo): recusar e o certo.
    it('NAO toma trava recente — outra execucao pode estar viva', async () => {
      (syncLockRepository.findLock as jest.Mock).mockResolvedValue(travaDeHa(5));

      await expect(useCase.execute('DAILY_INCREMENTAL')).rejects.toThrow(ConflictException);

      expect(syncLockRepository.releaseIfOlderThan).not.toHaveBeenCalled();
      expect(syncRunsRepository.create).not.toHaveBeenCalled();
    });

    // Duas instancias acham a mesma trava vencida: o delete condicional deixa so uma passar.
    it('desiste quando outra instancia recuperou a trava primeiro', async () => {
      (syncLockRepository.findLock as jest.Mock).mockResolvedValue(travaDeHa(45));
      (syncLockRepository.releaseIfOlderThan as jest.Mock).mockResolvedValue(false);

      await expect(useCase.execute('DAILY_INCREMENTAL')).rejects.toThrow(ConflictException);

      expect(syncRunsRepository.finish).not.toHaveBeenCalled();
      expect(syncRunsRepository.create).not.toHaveBeenCalled();
    });
  });

  it('avisa ADMIN e DEV quando a sincronizacao falha', async () => {
    (adapter.fetchAll as jest.Mock).mockRejectedValue(new Error('BigQuery fora do ar'));

    await expect(useCase.execute('DAILY_INCREMENTAL')).rejects.toThrow();

    expect(notifications.notifyManagers).toHaveBeenCalledWith(
      'ERROR', expect.stringMatching(/falhou/i), expect.stringContaining('BigQuery fora do ar'), ['ADMIN', 'DEV'], expect.any(String),
    );
  });
  // Parcelas futuras (05/10/2026): a tabela inadimplentes só tem vencidas.
  describe('parcelas futuras de parcelas_recebimento', () => {
    const vencida = () => makeRow({ id: 'r1', daysOverdue: 30, installmentNumber: '1', dueDate: '2026-09-01' });
    // parcelas_recebimento não tem e-mail nem telefone.
    const futura = (o: Record<string, unknown> = {}) =>
      makeRow({ id: 'f2', daysOverdue: 0, installmentNumber: '2', dueDate: '2026-12-01', email: null, phone: null, ...o });

    it('entra no MESMO título da dívida vencida, como PENDING', async () => {
      (adapter.fetchAll as jest.Mock).mockResolvedValue([vencida()]);
      (adapter.fetchUpcomingForDebtors as jest.Mock).mockResolvedValue({ upcoming: [futura()], paidHistory: [] });

      await useCase.execute('MANUAL' as any);

      const [dados] = (financialTitlesRepository.create as jest.Mock).mock.calls[0];
      expect(financialTitlesRepository.create).toHaveBeenCalledTimes(1);
      expect(dados.installments.map((i: any) => [i.sequenceNumber, i.status])).toEqual([[1, 'OVERDUE'], [2, 'PENDING']]);
    });

    it('sem dívida vencida correspondente, a futura não entra (aluno em dia não é inadimplente)', async () => {
      (adapter.fetchAll as jest.Mock).mockResolvedValue([vencida()]);
      (adapter.fetchUpcomingForDebtors as jest.Mock).mockResolvedValue({
        upcoming: [futura({ customerName: 'Outra Pessoa' })],
        paidHistory: [],
      });

      await useCase.execute('MANUAL' as any);

      const [dados] = (financialTitlesRepository.create as jest.Mock).mock.calls[0];
      expect(dados.installments).toHaveLength(1);
    });

    it('falha ao buscar as futuras não derruba a carga dos vencidos', async () => {
      (adapter.fetchAll as jest.Mock).mockResolvedValue([vencida()]);
      (adapter.fetchUpcomingForDebtors as jest.Mock).mockRejectedValue(new Error('BigQuery fora'));

      await useCase.execute('MANUAL' as any);

      expect(financialTitlesRepository.create).toHaveBeenCalled();
      expect(syncRunsRepository.finish).toHaveBeenCalledWith('run-1', expect.objectContaining({ status: 'COMPLETED' }));
    });

    it('promove a OVERDUE as futuras que agora estão em inadimplentes', async () => {
      (adapter.fetchAll as jest.Mock).mockResolvedValue([vencida()]);

      await useCase.execute('MANUAL' as any);

      expect(syncSourceRecordsRepository.promotePendingToOverdue).toHaveBeenCalledWith('bigquery_inadimplentes', ['r1']);
    });

    // 09/11/2026: parcela paga na origem continuava OVERDUE e aparecia para
    // negociar — a baixa dependia de a linha paga casar com uma dívida ainda em
    // `inadimplentes`, e o financeiro edita a linha ao registrar o pagamento.
    describe('baixa das parcelas pagas na origem', () => {
      afterEach(() => {
        delete process.env.FINANCIAL_SYNC_PAID_AT_SOURCE_BATCH;
        delete process.env.FINANCIAL_SYNC_IMPORT_PAID_HISTORY;
      });

      it('sempre roda (mesmo com o histórico pago desligado), com tudo que a origem dá como pago e teto 500', async () => {
        const pagas = [{ externalId: 'p9', amount: 498.11 }];
        (adapter.fetchPaidAtSource as jest.Mock).mockResolvedValue(pagas);

        await useCase.execute('MANUAL' as any);

        expect(adapter.fetchPaidAtSource).toHaveBeenCalledTimes(1);
        expect(syncSourceRecordsRepository.markPaidAtSource).toHaveBeenCalledWith('bigquery_inadimplentes', pagas, { limit: 500 });
      });

      it('teto configurável por FINANCIAL_SYNC_PAID_AT_SOURCE_BATCH', async () => {
        process.env.FINANCIAL_SYNC_PAID_AT_SOURCE_BATCH = '50';

        await useCase.execute('MANUAL' as any);

        expect(syncSourceRecordsRepository.markPaidAtSource).toHaveBeenCalledWith('bigquery_inadimplentes', [], { limit: 50 });
      });

      it('falha ao buscar as pagas não derruba a carga', async () => {
        (adapter.fetchAll as jest.Mock).mockResolvedValue([vencida()]);
        (adapter.fetchPaidAtSource as jest.Mock).mockRejectedValue(new Error('BigQuery fora'));

        await useCase.execute('MANUAL' as any);

        expect(financialTitlesRepository.create).toHaveBeenCalled();
        expect(syncSourceRecordsRepository.markPaidAtSource).not.toHaveBeenCalled();
        expect(syncRunsRepository.finish).toHaveBeenCalledWith('run-1', expect.objectContaining({ status: 'COMPLETED' }));
      });

      it('falha ao dar baixa também não derruba a carga', async () => {
        (syncSourceRecordsRepository.markPaidAtSource as jest.Mock).mockRejectedValue(new Error('timeout'));

        await useCase.execute('MANUAL' as any);

        expect(syncRunsRepository.finish).toHaveBeenCalledWith('run-1', expect.objectContaining({ status: 'COMPLETED' }));
      });
    });

    describe('histórico pago (FINANCIAL_SYNC_IMPORT_PAID_HISTORY)', () => {
      const anterior = futura({ id: 'p0', installmentNumber: '5', dueDate: '2026-07-01', paid: true });
      afterEach(() => {
        delete process.env.FINANCIAL_SYNC_IMPORT_PAID_HISTORY;
      });

      it('desligado (padrão): não pede o histórico', async () => {
        (adapter.fetchAll as jest.Mock).mockResolvedValue([vencida()]);

        await useCase.execute('MANUAL' as any);

        expect(adapter.fetchUpcomingForDebtors).toHaveBeenCalledWith();
      });

      it('ligado: parcela paga entra no mesmo título como PAID', async () => {
        process.env.FINANCIAL_SYNC_IMPORT_PAID_HISTORY = 'true';
        (adapter.fetchAll as jest.Mock).mockResolvedValue([vencida()]);
        (adapter.fetchUpcomingForDebtors as jest.Mock).mockResolvedValue({
          upcoming: [],
          paidHistory: [anterior],
        });

        await useCase.execute('MANUAL' as any);

        expect(adapter.fetchUpcomingForDebtors).toHaveBeenCalledWith({ includePaidHistory: true });
        const [dados] = (financialTitlesRepository.create as jest.Mock).mock.calls[0];
        const paga = dados.installments.find((i: any) => i.status === 'PAID');
        expect(paga).toEqual(expect.objectContaining({ status: 'PAID', paidAmount: paga.amount }));
      });

      it('entra em lotes: pula o que já foi importado e respeita o teto por carga', async () => {
        process.env.FINANCIAL_SYNC_IMPORT_PAID_HISTORY = 'true';
        process.env.FINANCIAL_SYNC_PAID_HISTORY_BATCH = '2';
        const paga = (id: string, n: string, due: string) => futura({ id, installmentNumber: n, dueDate: due, paid: true });
        (adapter.fetchAll as jest.Mock).mockResolvedValue([vencida()]);
        (adapter.fetchUpcomingForDebtors as jest.Mock).mockResolvedValue({
          upcoming: [],
          paidHistory: [paga('p3', '7', '2026-05-01'), paga('p1', '5', '2026-03-01'), paga('p2', '6', '2026-04-01'), paga('p0', '4', '2026-02-01')],
        });
        // p0 já entrou numa carga anterior.
        (syncSourceRecordsRepository.findCreatedExternalIds as jest.Mock)
          .mockImplementation(async (_s: string, ids: string[]) => new Set(ids.filter((i) => i === 'p0')));

        await useCase.execute('MANUAL' as any);
        delete process.env.FINANCIAL_SYNC_PAID_HISTORY_BATCH;

        const [dados] = (financialTitlesRepository.create as jest.Mock).mock.calls[0];
        const pagas = dados.installments.filter((i: any) => i.status === 'PAID').map((i: any) => i.sequenceNumber);
        // As 2 mais antigas que ainda não entraram: p1 (5) e p2 (6). p3 fica para a próxima.
        expect(pagas).toEqual([5, 6]);
      });
    });
  });
});
