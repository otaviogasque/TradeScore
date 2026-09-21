import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { SyncRunType } from '@prisma/client';
import { BigQueryInadimplentesAdapter } from '../infra/bigquery-inadimplentes.adapter';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { SyncLockRepository } from '../infra/sync-lock.repository';
import { SyncSourceRecordInput, SyncSourceRecordsRepository } from '../infra/sync-source-records.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { FinancialTitlesRepository } from '../../financial-titles/infra/financial-titles.repository';
import {
  externalIdFor,
  GroupedInadimplenteTitle,
  InstallmentDraft,
  groupInadimplenteRows,
} from '../domain/financial-sync.mapper';
import { BIGQUERY_INADIMPLENTES_SOURCE } from '../domain/inadimplente-source-row';
import { toSyncRunResponse } from '../domain/sync-run.entity';

/**
 * Correlaciona um installment recém-persistido de volta ao seu draft de
 * origem. sequenceNumber sozinho não é único dentro do grupo quando a linha
 * é "não numerada" (isUnnumbered — parcela=0 na origem): um mesmo título pode
 * ter várias parcelas com sequenceNumber=0, uma por vencimento. Usar
 * sequenceNumber+dueDate evita colapsar essas parcelas na mesma entrada do
 * ledger (o que quebraria a idempotência da sincronização nas próximas
 * execuções).
 */
function installmentCorrelationKey(part: { sequenceNumber: number; dueDate: Date | string }): string {
  return `${part.sequenceNumber}|${new Date(part.dueDate).getTime()}`;
}

/**
 * Pareia 1 para 1 cada installment persistido com o draft que o originou.
 *
 * Um Map simples por chave NAO serve: a origem tem grupos com varias linhas
 * distintas (id/real_id diferentes) e conteudo de negocio identico — mesmo
 * cliente, mesmo vencimento, mesma parcela=0, mesmo valor. Exemplo real:
 * ids 20318..20322, todos com vencimento 2019-05-31 e parcela 0. Com Map, as
 * cinco colidem na chave `0|<data>` e apenas o ULTIMO draft sobrevive; as cinco
 * parcelas criadas apontam para ele e os outros quatro externalId nunca entram
 * no ledger como CREATED. Resultado: a cada recarga eles parecem novos e o
 * sistema cria a parcela outra vez (178 duplicatas acumuladas em duas cargas).
 *
 * Aqui cada chave guarda uma FILA de drafts e cada installment consome um. Como
 * os drafts colidentes sao equivalentes em conteudo, qualquer ordem de consumo
 * produz o mesmo estado — o que importa e que cada externalId seja registrado
 * exatamente uma vez.
 */
function pairDraftsWithRows<T extends { sequenceNumber: number; dueDate: Date | string }>(
  drafts: InstallmentDraft[],
  rows: T[],
): Array<{ row: T; draft: InstallmentDraft }> {
  const filaPorChave = new Map<string, InstallmentDraft[]>();
  for (const draft of drafts) {
    const chave = installmentCorrelationKey(draft);
    const fila = filaPorChave.get(chave);
    if (fila) fila.push(draft);
    else filaPorChave.set(chave, [draft]);
  }

  const pares: Array<{ row: T; draft: InstallmentDraft }> = [];
  for (const row of rows) {
    const fila = filaPorChave.get(installmentCorrelationKey(row));
    const draft = fila?.shift();
    if (!draft) continue;
    pares.push({ row, draft });
  }
  return pares;
}

@Injectable()
export class RunFinancialSyncUseCase {
  private readonly logger = new Logger(RunFinancialSyncUseCase.name);

  constructor(
    private readonly adapter: BigQueryInadimplentesAdapter,
    private readonly syncRunsRepository: SyncRunsRepository,
    private readonly syncSourceRecordsRepository: SyncSourceRecordsRepository,
    private readonly customersRepository: CustomersRepository,
    private readonly financialTitlesRepository: FinancialTitlesRepository,
    private readonly syncLockRepository: SyncLockRepository,
  ) {}

  async execute(type: SyncRunType, triggeredById?: string) {
    const acquired = await this.syncLockRepository.tryAcquire();
    if (!acquired) {
      const running = await this.syncRunsRepository.findRunning();
      const minutesRunning = running
        ? Math.round((Date.now() - new Date(running.startedAt).getTime()) / 60000)
        : null;
      this.logger.warn(
        `Sincronização já em execução (run ${running?.id ?? 'desconhecida'}, iniciada há ${minutesRunning ?? '?'} min) — nova tentativa bloqueada. Recuperação manual via POST /financial-sync/runs/:id/force-fail se a run estiver travada.`,
      );
      throw new ConflictException('Já existe uma sincronização em execução.');
    }

    let syncRun: Awaited<ReturnType<SyncRunsRepository['create']>>;
    try {
      syncRun = await this.syncRunsRepository.create({ type, triggeredById });
    } catch (error) {
      await this.syncLockRepository.release();
      throw error;
    }
    await this.syncLockRepository.attach(syncRun.id);

    let createdCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    const ledger: SyncSourceRecordInput[] = [];

    try {
      const rows = await this.adapter.fetchAll();
      const { groups, rejections } = groupInadimplenteRows(rows);

      for (const rejection of rejections) {
        errorCount++;
        ledger.push({
          syncRunId: syncRun.id,
          sourceSystem: BIGQUERY_INADIMPLENTES_SOURCE,
          externalId: externalIdFor(rejection.sourceRow),
          action: 'ERROR',
          rawPayload: rejection.sourceRow,
          errorMessage: rejection.reason,
        });
      }

      const allExternalIds = groups.flatMap((group) =>
        group.installments.map((installment) => externalIdFor(installment.sourceRow)),
      );
      const alreadyCreated = await this.syncSourceRecordsRepository.findCreatedExternalIds(
        BIGQUERY_INADIMPLENTES_SOURCE,
        allExternalIds,
      );

      const groupKeys = groups.map((group) => group.groupKey);
      const existingTitleByGroupKey = await this.syncSourceRecordsRepository.findFinancialTitleIdsByGroupKeys(
        BIGQUERY_INADIMPLENTES_SOURCE,
        groupKeys,
      );

      for (const group of groups) {
        const { newInstallments, skippedInstallments } = this.splitByIdempotency(group, alreadyCreated);

        for (const installment of skippedInstallments) {
          skippedCount++;
          ledger.push({
            syncRunId: syncRun.id,
            sourceSystem: BIGQUERY_INADIMPLENTES_SOURCE,
            externalId: externalIdFor(installment.sourceRow),
            externalGroupId: group.groupKey,
            action: 'SKIPPED_EXISTING',
            rawPayload: installment.sourceRow,
          });
        }

        if (newInstallments.length === 0) continue;

        const existingTitleId = existingTitleByGroupKey.get(group.groupKey);

        if (existingTitleId) {
          await this.appendToExistingTitle(existingTitleId, group, newInstallments, syncRun.id, ledger);
        } else {
          await this.createCustomerAndTitle(group, newInstallments, syncRun.id, ledger);
        }
        createdCount += newInstallments.length;
      }

      await this.syncSourceRecordsRepository.createMany(ledger);

      const finished = await this.syncRunsRepository.finish(syncRun.id, {
        status: 'COMPLETED',
        totalRecords: rows.length,
        createdCount,
        skippedCount,
        errorCount,
      });
      await this.syncLockRepository.release();
      return toSyncRunResponse(finished);
    } catch (error: any) {
      await this.syncSourceRecordsRepository.createMany(ledger);
      await this.syncRunsRepository.finish(syncRun.id, {
        status: 'FAILED',
        createdCount,
        skippedCount,
        errorCount,
        errorMessage: error?.message ?? 'Erro desconhecido durante a sincronização',
      });
      await this.syncLockRepository.release();
      throw error;
    }
  }

  private splitByIdempotency(group: GroupedInadimplenteTitle, alreadyCreated: Set<string>) {
    const newInstallments: InstallmentDraft[] = [];
    const skippedInstallments: InstallmentDraft[] = [];
    for (const installment of group.installments) {
      if (alreadyCreated.has(externalIdFor(installment.sourceRow))) skippedInstallments.push(installment);
      else newInstallments.push(installment);
    }
    return { newInstallments, skippedInstallments };
  }

  private async appendToExistingTitle(
    financialTitleId: string,
    group: GroupedInadimplenteTitle,
    newInstallments: InstallmentDraft[],
    syncRunId: string,
    ledger: SyncSourceRecordInput[],
  ) {
    const created = await this.financialTitlesRepository.addInstallments(
      financialTitleId,
      newInstallments.map((installment) => ({
        sequenceNumber: installment.sequenceNumber,
        dueDate: installment.dueDate,
        amount: installment.amount,
        status: installment.status,
      })),
    );
    if (group.title.isWrittenOff) {
      await this.financialTitlesRepository.markWrittenOff(financialTitleId);
    }

    for (const { row: installmentRow, draft } of pairDraftsWithRows(newInstallments, created)) {
      ledger.push({
        syncRunId,
        sourceSystem: BIGQUERY_INADIMPLENTES_SOURCE,
        externalId: externalIdFor(draft.sourceRow),
        externalGroupId: group.groupKey,
        action: 'CREATED',
        financialTitleId,
        installmentId: installmentRow.id,
        rawPayload: draft.sourceRow,
      });
    }
  }

  private async createCustomerAndTitle(
    group: GroupedInadimplenteTitle,
    newInstallments: InstallmentDraft[],
    syncRunId: string,
    ledger: SyncSourceRecordInput[],
  ) {
    let customer = await this.customersRepository.findByIdentity({
      email: group.customerIdentity.email ?? undefined,
      phone: group.customerIdentity.phone ?? undefined,
    });
    if (!customer) {
      customer = await this.customersRepository.create({
        name: group.customerIdentity.name,
        email: group.customerIdentity.email,
        phone: group.customerIdentity.phone,
        tag: group.customerIdentity.profile,
      });
    }

    const totalAmount = newInstallments.reduce((sum, installment) => sum + installment.amount, 0);
    const title = await this.financialTitlesRepository.create({
      customerId: customer.id,
      // `description` NÃO é preenchido pelo sync — é o campo "Produto", de
      // preenchimento exclusivamente manual (informado na criação do inadimplente).
      //
      // A origem manda NOME DE CLIENTE em `descricao`: dos 9301 títulos sincronizados,
      // 86% tinham description idêntica ao Customer.name e 14% o nome + uma anotação
      // ("- FALTA ENVIO LINK", "- acesso bloqueado"). Isso enchia o filtro "Produto"
      // da listagem com milhares de nomes de pessoa, já que productDescriptions é
      // montado a partir daqui (ver customer-summary.ts).
      //
      // Nada de informação se perde: o nome já vive em Customer.name, e o que mais se
      // parece com produto na origem (`centro_custo`) continua vindo em costCenter.
      // A chave de agrupamento segue usando row.description e NÃO muda — ela já
      // inclui a identidade do cliente, então o nome ali não discrimina nada
      // (ver financial-title-grouping.strategy.ts).
      costCenter: group.title.costCenter ?? undefined,
      unit: group.title.unit ?? undefined,
      paymentMethod: group.title.paymentMethod ?? undefined,
      totalInstallments: newInstallments.length,
      totalAmount,
      installments: newInstallments.map((installment) => ({
        sequenceNumber: installment.sequenceNumber,
        dueDate: installment.dueDate,
        amount: installment.amount,
        status: installment.status,
      })),
    });
    if (group.title.isWrittenOff) {
      await this.financialTitlesRepository.markWrittenOff(title.id);
    }

    for (const { row: installmentRow, draft } of pairDraftsWithRows(newInstallments, title.installments)) {
      ledger.push({
        syncRunId,
        sourceSystem: BIGQUERY_INADIMPLENTES_SOURCE,
        externalId: externalIdFor(draft.sourceRow),
        externalGroupId: group.groupKey,
        action: 'CREATED',
        financialTitleId: title.id,
        installmentId: installmentRow.id,
        rawPayload: draft.sourceRow,
      });
    }
  }
}
