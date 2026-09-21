import { ConflictException } from '@nestjs/common';
import { RunFinancialSyncUseCase } from './run-financial-sync.use-case';
import { BigQueryInadimplentesAdapter } from '../infra/bigquery-inadimplentes.adapter';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { SyncSourceRecordsRepository } from '../infra/sync-source-records.repository';
import { SyncLockRepository } from '../infra/sync-lock.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { FinancialTitlesRepository } from '../../financial-titles/infra/financial-titles.repository';
import { InadimplenteSourceRow } from '../domain/inadimplente-source-row';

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
  let useCase: RunFinancialSyncUseCase;

  beforeEach(() => {
    adapter = { fetchAll: jest.fn().mockResolvedValue([]) };
    syncRunsRepository = {
      findRunning: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'run-1' }),
      finish: jest.fn().mockResolvedValue({ id: 'run-1', status: 'COMPLETED' }),
    };
    syncSourceRecordsRepository = {
      findCreatedExternalIds: jest.fn().mockResolvedValue(new Set()),
      findFinancialTitleIdsByGroupKeys: jest.fn().mockResolvedValue(new Map()),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
    };
    syncLockRepository = {
      tryAcquire: jest.fn().mockResolvedValue(true),
      attach: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
    };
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

  it('pula (SKIPPED_EXISTING) linhas já processadas em execução anterior', async () => {
    (syncSourceRecordsRepository.findCreatedExternalIds as jest.Mock).mockResolvedValue(
      new Set(['r1']),
    );
    (adapter.fetchAll as jest.Mock).mockResolvedValue([makeRow({ id: 'r1', realId: 'mysql-1' })]);

    await useCase.execute('DAILY_INCREMENTAL');

    expect(financialTitlesRepository.create).not.toHaveBeenCalled();
    expect(syncSourceRecordsRepository.createMany).toHaveBeenCalledWith([
      expect.objectContaining({ action: 'SKIPPED_EXISTING', externalId: 'r1' }),
    ]);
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

    const registros = (syncSourceRecordsRepository.createMany as jest.Mock).mock.calls[0][0]
      .filter((r: any) => r.action === 'CREATED');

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

    const registros = (syncSourceRecordsRepository.createMany as jest.Mock).mock.calls[0][0]
      .filter((r: any) => r.action === 'CREATED');

    expect(new Set(registros.map((r: any) => r.externalId))).toEqual(new Set(['900', '901']));
    expect(new Set(registros.map((r: any) => r.installmentId))).toEqual(new Set(['inst-x', 'inst-y']));
  });
});
