import { ConflictException, Injectable, Logger, Optional } from '@nestjs/common';
import { SyncRunType } from '@prisma/client';
import { BigQueryInadimplentesAdapter, OpenAtSource, PaidAtSource } from '../infra/bigquery-inadimplentes.adapter';
import { SyncRunsRepository } from '../infra/sync-runs.repository';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { SyncLockRepository } from '../infra/sync-lock.repository';
import { SyncSourceRecordInput, SyncSourceRecordsRepository, TrackedInstallment } from '../infra/sync-source-records.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { FinancialTitlesRepository } from '../../financial-titles/infra/financial-titles.repository';
import {
  externalIdFor,
  GroupedInadimplenteTitle,
  InstallmentDraft,
  groupInadimplenteRows,
} from '../domain/financial-sync.mapper';
import { BIGQUERY_INADIMPLENTES_SOURCE, InadimplenteSourceRow } from '../domain/inadimplente-source-row';
import {
  attachByStudentName,
  attachUpcomingInstallments,
  KnownStudent,
  personNameKey,
} from '../domain/upcoming-installments';
import { countryFromPhone } from '../../customers/domain/country-from-phone';
import { toSyncRunResponse } from '../domain/sync-run.entity';

/** Teto de parcelas do histórico pago por carga — ver FINANCIAL_SYNC_PAID_HISTORY_BATCH. */
const DEFAULT_PAID_HISTORY_BATCH = 2000;

/**
 * Teto de baixas (parcela em aberto aqui, paga na origem) por carga — ver
 * FINANCIAL_SYNC_PAID_AT_SOURCE_BATCH. Cada baixa recalcula o título dela; 500
 * cabe na folga da função. Em 09/11/2026 havia 1.792 atrasadas: entram em ~4
 * cargas, e depois disso o volume diário é o de pagamentos do dia.
 */
const DEFAULT_PAID_AT_SOURCE_BATCH = 500;

/**
 * Teto de parcelas a vencer corrigidas por carga (troca de plano na origem) —
 * ver FINANCIAL_SYNC_RECONCILE_BATCH. Em 13/11/2026 eram 341 (309 a cancelar,
 * 32 com valor ou vencimento novo): cabem numa carga só.
 */
const DEFAULT_RECONCILE_BATCH = 500;

/**
 * Teto de parcelas VENCIDAS corrigidas por carga (reagendadas, e canceladas) —
 * ver FINANCIAL_SYNC_RECONCILE_OVERDUE_BATCH. Em 17/12/2026 havia ~1.071
 * a cancelar: 500 por carga esgota em 3 dias sem arriscar o limite de 300 s.
 */
const DEFAULT_RECONCILE_OVERDUE_BATCH = 500;

/**
 * Teto de parcelas de alunos ativos fora de `inadimplentes` por carga — ver
 * FINANCIAL_SYNC_ACTIVE_STUDENTS_BATCH. Em 13/11/2026 eram 7.672 a importar e a
 * carga diária já levava 139–266 s de 300 s: 500 (~12 s) cabe; o resto entra
 * nas cargas seguintes. Para trazer tudo de uma vez, rode a carga local com a
 * variável alta (sem o limite de tempo da Vercel).
 */
const DEFAULT_ACTIVE_STUDENTS_BATCH = 500;

/** Cadastro sem e-mail nem telefone, por nome — ver adotarCadastroSemContato. */
type CadastrosSemContato = Map<string, Array<{ id: string }>>;

/**
 * Dispara a consulta já e devolve quem a lê depois. Erro não vira "unhandled
 * rejection" enquanto ninguém lê: só é relançado na leitura, dentro do
 * try/catch do passo que precisa do resultado.
 */
function emParalelo<T>(promessa: Promise<T>): () => Promise<T> {
  const resultado = promessa.then(
    (valor) => ({ ok: true as const, valor }),
    (erro) => ({ ok: false as const, erro }),
  );
  return async () => {
    const r = await resultado;
    if (r.ok === false) throw r.erro;
    return r.valor;
  };
}

function positiveEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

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

/**
 * Idade a partir da qual a trava é tida como abandonada.
 *
 * Em 22/09/2026 a função da Vercel morreu no meio do sync e não liberou a
 * trava; os crons de 23 e 24/09 foram recusados em silêncio e 804 parcelas
 * (R$ 2,4 mi) deixaram de entrar por dois dias. Só se descobriu porque alguém
 * perguntou quando tinha chegado o último inadimplente.
 *
 * 30 minutos fica muito acima de qualquer vida possível de uma invocação da
 * Vercel (o teto é 300 s no Hobby, 800 s no Pro), então uma trava mais velha
 * que isso só pode ser de um processo morto. E fica acima das cargas locais
 * medidas (449 s a inicial, 349 s a de recuperação) com folga, para não tomar a
 * trava de uma execução viva rodada por script.
 */
const TRAVA_VENCIDA_MS = 30 * 60_000;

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
    // Opcional para os scripts de carga, que montam o caso de uso à mão e não
    // têm onde notificar. Na aplicação o Nest sempre injeta.
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async execute(type: SyncRunType, triggeredById?: string) {
    let acquired = await this.syncLockRepository.tryAcquire();
    if (!acquired) acquired = await this.recuperarTravaVencida();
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

    try {
      // Consultas ao BigQuery que não dependem da carga dos vencidos: começam
      // junto com ela. Em sequência somariam ~19 s (medido em 13/11/2026: 12 s
      // as em aberto, 7 s as a vencer) a uma carga que já chegava a 266 s de 300 s.
      const aVencerNaOrigem = emParalelo(this.adapter.fetchAllUpcoming());
      const emAbertoNaOrigem = emParalelo(this.adapter.fetchOpenAtSource());
      // Também antecipada (17/12/2026): em sequência eram mais ~8 s no fim.
      const pagasNaOrigem = emParalelo(this.adapter.fetchPaidAtSource());
      // No banco, mas pelo mesmo motivo: leva de 4 a 65 s, e aqui ele está ocioso.
      // Falhou? As etapas que sabem consultar sozinhas consultam (undefined).
      const lerAcompanhadas = emParalelo(this.syncSourceRecordsRepository.findTracked(BIGQUERY_INADIMPLENTES_SOURCE));
      const acompanhadas = () =>
        lerAcompanhadas().catch((error: any) => {
          this.logger.warn(`Parcelas acompanhadas não lidas no começo da carga: ${error?.message ?? error}`);
          return undefined;
        });

      const rows = await this.adapter.fetchAll();

      // Parcelas futuras das mesmas dívidas (parcelas_recebimento), para o
      // histórico do aluno mostrar o cronograma inteiro e não só o que atrasou.
      // Entram como PENDING e herdam a identidade da dívida vencida — ver
      // upcoming-installments.ts. Falha aqui não derruba a carga dos vencidos:
      // as futuras são complemento, os vencidos são o que a cobrança usa.
      //
      // Com FINANCIAL_SYNC_IMPORT_PAID_HISTORY=true, as parcelas JÁ PAGAS dessas
      // dívidas também entram (como PAID), para o histórico mostrar o que o aluno
      // pagou antes de atrasar. Desligado por padrão: aumenta o volume da carga.
      const importPaidHistory = process.env.FINANCIAL_SYNC_IMPORT_PAID_HISTORY === 'true';
      // Histórico pago entra em LOTES: a carga diária leva ~110 s e cada parcela
      // gravada ~25 ms; sem teto, a primeira carga (15,7 mil pagas em 26/10/2026)
      // passaria do limite de 300 s da função. 2.000 por dia ≈ +50 s; o resto entra
      // nas cargas seguintes (o que já foi importado é pulado).
      const paidHistoryBatch = positiveEnv('FINANCIAL_SYNC_PAID_HISTORY_BATCH', DEFAULT_PAID_HISTORY_BATCH);
      let upcomingRows: InadimplenteSourceRow[] = [];
      try {
        const futuras = importPaidHistory
          ? await this.adapter.fetchUpcomingForDebtors({ includePaidHistory: true })
          : await this.adapter.fetchUpcomingForDebtors();
        let paidHistory = futuras.paidHistory ?? [];
        let paidHistoryPending = 0;
        if (paidHistory.length > 0) {
          const jaImportadas = await this.syncSourceRecordsRepository.findCreatedExternalIds(
            BIGQUERY_INADIMPLENTES_SOURCE,
            paidHistory.map((row) => externalIdFor(row)),
          );
          // Das mais antigas para as mais novas: ordem estável entre as cargas.
          const novas = paidHistory
            .filter((row) => !jaImportadas.has(externalIdFor(row)))
            .sort((a, b) => String(a.dueDate ?? '').localeCompare(String(b.dueDate ?? '')));
          paidHistory = novas.slice(0, paidHistoryBatch);
          paidHistoryPending = novas.length - paidHistory.length;
        }
        const encaixe = attachUpcomingInstallments(rows, [...futuras.upcoming, ...paidHistory]);
        upcomingRows = encaixe.attached;
        this.logger.log(
          `Parcelas futuras: ${encaixe.attached.length} encaixadas, ${encaixe.unmatched} sem dívida vencida, ` +
            `${encaixe.ambiguous} ambíguas (homônimos), ${encaixe.nameMismatch} com nome de outra pessoa` +
            (importPaidHistory
              ? `; histórico pago: ${paidHistory.length} nesta carga, ${paidHistoryPending} para as próximas.`
              : '.'),
        );
      } catch (error: any) {
        this.logger.warn(`Parcelas futuras não carregadas nesta execução: ${error?.message ?? error}`);
      }

      // Alunos ativos fora de `inadimplentes` (em dia) — ver carregarAlunosAtivos.
      let activeStudentRows: InadimplenteSourceRow[] = [];
      let semContato: CadastrosSemContato = new Map();
      try {
        const carga = await this.carregarAlunosAtivos(rows, upcomingRows, aVencerNaOrigem);
        activeStudentRows = carga.rows;
        semContato = carga.semContato;
      } catch (error: any) {
        this.logger.warn(`Alunos ativos fora de inadimplentes não carregados nesta execução: ${error?.message ?? error}`);
      }

      const { groups, rejections } = groupInadimplenteRows([...rows, ...upcomingRows, ...activeStudentRows]);

      // Rejeições vão para o ledger já, e não no fim: é a quarentena que a tela
      // de execuções mostra, e ela não pode sumir se a execução morrer depois.
      await this.syncSourceRecordsRepository.createMany(
        rejections.map((rejection) => {
          errorCount++;
          return {
            syncRunId: syncRun.id,
            sourceSystem: BIGQUERY_INADIMPLENTES_SOURCE,
            externalId: externalIdFor(rejection.sourceRow),
            action: 'ERROR' as const,
            rawPayload: rejection.sourceRow,
            errorMessage: rejection.reason,
          };
        }),
      );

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

        // Parcela já sincronizada só entra na contagem. Até 24/09/2026 cada uma
        // gerava um registro SKIPPED_EXISTING com o payload inteiro — 89 mil
        // linhas por dia que ninguém lia (a idempotência só consulta CREATED) e
        // que eram a maior parte do tempo da execução. Com a função limitada a
        // 300 s na Vercel, esse peso morto era o que empurrava o sync para fora
        // do tempo.
        skippedCount += skippedInstallments.length;

        if (newInstallments.length === 0) continue;

        // O ledger do grupo é gravado LOGO depois das parcelas dele, e não em
        // lote no fim da execução. É a correção que importa aqui: se a Vercel
        // matar a função no meio, parcela gravada sem registro no ledger é
        // parcela que a próxima execução cria de novo — o mecanismo da
        // duplicação de 21/09/2026. Gravando por grupo, a janela de exposição
        // cai de "a execução inteira" para "um grupo". Não é atômico (isso
        // exigiria passar a transação pelos repositórios); o risco que sobra é
        // a morte cair exatamente entre as duas escritas de um único grupo.
        const ledgerDoGrupo: SyncSourceRecordInput[] = [];
        const existingTitleId = existingTitleByGroupKey.get(group.groupKey);

        if (existingTitleId) {
          await this.appendToExistingTitle(existingTitleId, group, newInstallments, syncRun.id, ledgerDoGrupo);
        } else {
          await this.createCustomerAndTitle(group, newInstallments, syncRun.id, ledgerDoGrupo, semContato);
        }
        await this.syncSourceRecordsRepository.createMany(ledgerDoGrupo);
        createdCount += newInstallments.length;
      }

      // O sync só acrescenta parcela nova. A futura que venceu (está agora em
      // `inadimplentes`) vira OVERDUE — só toca parcela PENDING.
      const promovidas = await this.syncSourceRecordsRepository.promotePendingToOverdue(
        BIGQUERY_INADIMPLENTES_SOURCE,
        rows.map((row) => externalIdFor(row)),
        await acompanhadas(),
      );
      if (promovidas) this.logger.log(`Parcelas futuras que venceram: ${promovidas}.`);

      const pagas = await this.baixarPagasNaOrigem(pagasNaOrigem, syncRun.id);
      await this.reconciliarParcelasAVencer(pagas, rows, emAbertoNaOrigem, syncRun.id, await acompanhadas());
      if (pagas) {
        await this.reconciliarVencidas(pagas, rows, emAbertoNaOrigem, await acompanhadas(), syncRun.id);
      }

      const finished = await this.syncRunsRepository.finish(syncRun.id, {
        status: 'COMPLETED',
        totalRecords: rows.length + upcomingRows.length + activeStudentRows.length,
        createdCount,
        skippedCount,
        errorCount,
      });
      await this.syncLockRepository.release();
      return toSyncRunResponse(finished);
    } catch (error: any) {
      await this.syncRunsRepository.finish(syncRun.id, {
        status: 'FAILED',
        createdCount,
        skippedCount,
        errorCount,
        errorMessage: error?.message ?? 'Erro desconhecido durante a sincronização',
      });
      await this.syncLockRepository.release();
      this.notificar(
        'ERROR',
        'Sincronização de inadimplentes falhou',
        `A carga do BigQuery parou com erro depois de criar ${createdCount} parcela(s): ` +
          `${error?.message ?? 'erro desconhecido'}. Novos inadimplentes não entraram.`,
      );
      throw error;
    }
  }

  /**
   * Parcelas a vencer que não se encaixaram em nenhuma dívida vencida — de
   * alunos em dia, que não estão em `inadimplentes`, ou de outra dívida de quem
   * está. Ligadas ao aluno pelo nome (attachByStudentName).
   *
   * Em lotes de FINANCIAL_SYNC_ACTIVE_STUDENTS_BATCH, do mesmo jeito do
   * histórico pago: o que já foi importado é pulado, e a ordem (aluno, depois
   * vencimento) mantém o cronograma de cada aluno junto no mesmo lote.
   *
   * Devolve também os cadastros sem e-mail nem telefone por nome, que
   * createCustomerAndTitle usa para não duplicar o aluno quando ele entra em
   * `inadimplentes` com e-mail depois de ter sido carregado só pelo nome.
   */
  private async carregarAlunosAtivos(
    vencidas: InadimplenteSourceRow[],
    jaEncaixadas: InadimplenteSourceRow[],
    aVencerNaOrigem: () => Promise<InadimplenteSourceRow[]>,
  ): Promise<{ rows: InadimplenteSourceRow[]; semContato: CadastrosSemContato }> {
    const [todas, clientes] = await Promise.all([
      aVencerNaOrigem(),
      this.customersRepository.findAllIdentities(),
    ]);

    // Só nomes de UM cadastro na base inteira, e esse cadastro sem contato — a
    // mesma regra de unicidade de attachByStudentName. Em 13/11/2026, 5.853 dos
    // 10.955 cadastros não tinham e-mail nem telefone; com homônimo (tenha ele
    // contato ou não), não dá para saber de quem é o e-mail novo.
    const porNome = new Map<string, typeof clientes>();
    for (const c of clientes) {
      const nome = personNameKey(c.name);
      if (!nome) continue;
      porNome.set(nome, [...(porNome.get(nome) ?? []), c]);
    }
    const semContato: CadastrosSemContato = new Map();
    for (const [nome, lista] of porNome) {
      if (lista.length === 1 && !lista[0].email?.trim() && !lista[0].phone?.trim()) {
        semContato.set(nome, [{ id: lista[0].id }]);
      }
    }

    const naCarga = new Set([...vencidas, ...jaEncaixadas].map((row) => externalIdFor(row)));
    const candidatas = todas.filter((row) => !naCarga.has(externalIdFor(row)));
    const jaImportadas = await this.syncSourceRecordsRepository.findCreatedExternalIds(
      BIGQUERY_INADIMPLENTES_SOURCE,
      candidatas.map((row) => externalIdFor(row)),
    );
    const novas = candidatas
      .filter((row) => !jaImportadas.has(externalIdFor(row)))
      .sort(
        (a, b) =>
          personNameKey(a.customerName).localeCompare(personNameKey(b.customerName)) ||
          String(a.dueDate ?? '').localeCompare(String(b.dueDate ?? '')),
      );
    // A linha vencida leva o cadastro em que já foi importada. Sem isso, o
    // cadastro sem contato que o sync criou a partir dela (chave `id:`) e a
    // própria linha (chave `name:`) contavam como dois alunos de mesmo nome, e as
    // parcelas a vencer dele nunca entravam (14/12/2026: 233 parcelas, 28
    // alunos). Só consulta o ledger para os nomes que estão na fila: o filtro
    // "nome repetido" pegava 95 mil das 95 mil vencidas (toda dívida tem várias
    // parcelas), e a carga já roda perto do limite de 300 s.
    const vencidasComNome = vencidas.filter((row) => row.customerName);
    const nomesNaFila = new Set(novas.map((row) => personNameKey(row.customerName)).filter(Boolean));
    const cadastroDaVencida = await this.syncSourceRecordsRepository.findCustomerIdsByExternalIds(
      BIGQUERY_INADIMPLENTES_SOURCE,
      vencidasComNome
        .filter((row) => nomesNaFila.has(personNameKey(row.customerName)))
        .map((row) => externalIdFor(row)),
    );
    const conhecidos: KnownStudent[] = [
      ...clientes.map((c) => ({ customerId: c.id, name: c.name, email: c.email, phone: c.phone, profile: c.tag })),
      ...vencidasComNome.map((row) => ({
        customerId: cadastroDaVencida.get(externalIdFor(row)) ?? null,
        name: row.customerName,
        email: row.email,
        phone: row.phone,
        profile: row.profile,
      })),
    ];
    // Casa por nome a fila INTEIRA e só então corta o lote. Até 28/11/2026 o
    // corte vinha antes: as parcelas de homônimos (descartadas, nunca importadas)
    // ficavam para sempre no começo da fila alfabética e ocupavam vaga do lote em
    // toda carga — medido: 220 das 500 vagas no dia, 350 na fila e crescendo, e
    // parcelas de alunos sem problema nenhum esperando semanas. O casamento é
    // em memória (sem consulta), então rodar sobre a fila toda custa pouco.
    // A ordem (aluno, vencimento) se mantém: attachByStudentName preserva a
    // ordem de entrada.
    const r = attachByStudentName(novas, conhecidos);
    const batch = positiveEnv('FINANCIAL_SYNC_ACTIVE_STUDENTS_BATCH', DEFAULT_ACTIVE_STUDENTS_BATCH);
    const lote = r.attached.slice(0, batch);
    this.logger.log(
      `Alunos ativos fora de inadimplentes: ${lote.length} parcelas nesta carga; ` +
        `${r.attached.length - lote.length} para as próximas; ` +
        `${r.ambiguous} de homônimos ficaram de fora (nome igual a mais de um aluno).`,
    );
    return { rows: lote, semContato };
  }

  /**
   * Parcela em aberto aqui (PENDING ou OVERDUE) que a origem já dá como paga
   * vira PAID — ver BigQueryInadimplentesAdapter.fetchPaidAtSource e
   * SyncSourceRecordsRepository.markPaidAtSource.
   *
   * Independe de FINANCIAL_SYNC_IMPORT_PAID_HISTORY: o histórico decide se as
   * pagas ANTIGAS aparecem na tela; esta baixa decide se uma parcela paga
   * continua contando como dívida, e isso nunca pode ficar desligado.
   *
   * Falha aqui não derruba a carga: os vencidos novos já foram gravados, e o
   * que não baixou hoje baixa na próxima execução.
   */
  private async baixarPagasNaOrigem(
    pagasNaOrigem: () => Promise<PaidAtSource[]>,
    syncRunId: string,
  ): Promise<PaidAtSource[] | null> {
    let pagas: PaidAtSource[];
    try {
      pagas = await pagasNaOrigem();
    } catch (error: any) {
      this.logger.warn(`Baixa das parcelas pagas na origem não executada: ${error?.message ?? error}`);
      return null;
    }
    try {
      const { paid, amountMismatch } = await this.syncSourceRecordsRepository.markPaidAtSource(
        BIGQUERY_INADIMPLENTES_SOURCE,
        pagas,
        { limit: positiveEnv('FINANCIAL_SYNC_PAID_AT_SOURCE_BATCH', DEFAULT_PAID_AT_SOURCE_BATCH) },
      );
      if (paid || amountMismatch) {
        this.logger.log(
          `Pagas na origem: ${paid} baixadas; ${amountMismatch} em aberto aqui com valor diferente na origem (não baixadas).`,
        );
      }
    } catch (error: any) {
      this.logger.warn(`Baixa das parcelas pagas na origem não executada: ${error?.message ?? error}`);
    }
    // Renegociação feita direto no Financeiro: a parcela antiga, cuja linha
    // virou entrada do acordo, sai da dívida (ver
    // SyncSourceRecordsRepository.cancelReplacedByRenegotiationAtSource). Mesmo
    // teto da baixa, e falha aqui também não derruba a carga.
    try {
      const { cancelled } = await this.syncSourceRecordsRepository.cancelReplacedByRenegotiationAtSource(
        BIGQUERY_INADIMPLENTES_SOURCE,
        pagas,
        syncRunId,
        { limit: positiveEnv('FINANCIAL_SYNC_PAID_AT_SOURCE_BATCH', DEFAULT_PAID_AT_SOURCE_BATCH) },
      );
      if (cancelled) {
        this.logger.log(`Renegociadas no Financeiro: ${cancelled} parcelas antigas canceladas (substituídas pelo acordo).`);
      }
    } catch (error: any) {
      this.logger.warn(`Cancelamento das parcelas renegociadas no Financeiro não executado: ${error?.message ?? error}`);
    }
    return pagas;
  }

  /**
   * Upgrade/downsell: o financeiro reescreve o plano do aluno na origem e as
   * parcelas a vencer daqui ficavam com os valores antigos — ver
   * SyncSourceRecordsRepository.reconcileUpcomingWithSource.
   *
   * Precisa da lista de pagas (`pagas`): sem ela não dá para separar "sumiu da
   * origem" de "foi paga", e cancelar uma paga seria errado. Por isso não roda
   * quando a baixa não conseguiu ler a origem. Falha aqui não derruba a carga.
   */
  private async reconciliarParcelasAVencer(
    pagas: PaidAtSource[] | null,
    vencidas: InadimplenteSourceRow[],
    emAbertoNaOrigem: () => Promise<OpenAtSource[]>,
    syncRunId?: string,
    acompanhadas?: TrackedInstallment[],
  ): Promise<void> {
    if (!pagas) {
      this.logger.warn('Parcelas a vencer não reconciliadas: a lista de pagas da origem não foi lida.');
      return;
    }
    try {
      const emAberto = await emAbertoNaOrigem();
      const r = await this.syncSourceRecordsRepository.reconcileUpcomingWithSource(
        BIGQUERY_INADIMPLENTES_SOURCE,
        {
          open: emAberto,
          paidIds: pagas.map((p) => p.externalId),
          overdueIds: vencidas.map((row) => externalIdFor(row)),
        },
        { limit: positiveEnv('FINANCIAL_SYNC_RECONCILE_BATCH', DEFAULT_RECONCILE_BATCH) },
      );
      if (r.updated || r.cancelled || r.vanished) {
        this.logger.log(
          `Parcelas a vencer (troca de plano na origem): ${r.updated} com valor/vencimento atualizado, ` +
            `${r.cancelled} canceladas de ${r.vanished} que saíram da origem (${r.tracked} acompanhadas).`,
        );
      }
      if (r.cancelSkipped && r.vanished) {
        this.notificar(
          'WARNING',
          'Cronograma da origem incompleto',
          `${r.vanished} de ${r.tracked} parcelas a vencer sumiram de parcelas_recebimento de uma vez. ` +
            `Parece falha na carga da origem, então nada foi cancelado.`,
        );
      }
    } catch (error: any) {
      this.logger.warn(`Parcelas a vencer não reconciliadas: ${error?.message ?? error}`);
    }

    // Baixa desfeita no Financeiro: parcela paga aqui só porque a origem dizia,
    // e que a origem voltou a dar como em aberto, é reaberta (07/12/2026) — ver
    // SyncSourceRecordsRepository.reopenUnpaidAtSource. Falha não derruba a carga.
    if (!syncRunId) return;
    try {
      const r = await this.syncSourceRecordsRepository.reopenUnpaidAtSource(
        BIGQUERY_INADIMPLENTES_SOURCE,
        await emAbertoNaOrigem(),
        syncRunId,
        { tracked: acompanhadas },
      );
      if (r.reopened || r.amountMismatch) {
        this.logger.log(
          `Baixa desfeita no Financeiro: ${r.reopened} parcelas reabertas; ` +
            `${r.amountMismatch} pagas aqui e em aberto lá com outro valor (não reabertas).`,
        );
      }
      if (r.reopenSkipped && r.candidates) {
        this.notificar(
          'WARNING',
          'Parcelas pagas voltaram a aparecer em aberto na origem',
          `${r.candidates} parcelas pagas aparecem em aberto em parcelas_recebimento de uma vez. ` +
            `Parece falha na carga da origem, então nada foi reaberto.`,
        );
      }
    } catch (error: any) {
      this.logger.warn(`Reabertura de parcelas com baixa desfeita na origem não executada: ${error?.message ?? error}`);
    }
  }

  /**
   * Parcelas vencidas que sumiram ou mudaram de data no Financeiro — ver
   * SyncSourceRecordsRepository.reconcileOverdueWithSource. Como a lista de
   * parcelas é lida no começo da carga, parcela reaberta ou vencida NESTA carga
   * só é revista na próxima. Falha aqui não derruba a carga.
   */
  private async reconciliarVencidas(
    pagas: PaidAtSource[],
    vencidas: InadimplenteSourceRow[],
    emAbertoNaOrigem: () => Promise<OpenAtSource[]>,
    acompanhadas: TrackedInstallment[] | undefined,
    syncRunId: string,
  ): Promise<void> {
    if (!acompanhadas) return;
    try {
      const r = await this.syncSourceRecordsRepository.reconcileOverdueWithSource(
        BIGQUERY_INADIMPLENTES_SOURCE,
        acompanhadas,
        {
          open: await emAbertoNaOrigem(),
          paidIds: pagas.map((p) => p.externalId),
          overdueIds: vencidas.map((row) => externalIdFor(row)),
        },
        syncRunId,
        { limit: positiveEnv('FINANCIAL_SYNC_RECONCILE_OVERDUE_BATCH', DEFAULT_RECONCILE_OVERDUE_BATCH) },
      );
      if (r.rescheduled || r.cancelled || r.vanished) {
        this.logger.log(
          `Vencidas corrigidas pela origem: ${r.rescheduled} reagendadas, ` +
            `${r.cancelled} canceladas de ${r.vanished} que saíram da origem (${r.tracked} acompanhadas); ` +
            `${r.withoutTrace} mantidas por o aluno não ter mais nada na origem.`,
        );
      }
      if (r.cancelSkipped && r.vanished) {
        this.notificar(
          'WARNING',
          'Parcelas vencidas sumiram da origem',
          `${r.vanished} de ${r.tracked} parcelas vencidas sumiram do Financeiro de uma vez. ` +
            `Parece falha na carga da origem, então nada foi cancelado.`,
        );
      }
    } catch (error: any) {
      this.logger.warn(`Parcelas vencidas não reconciliadas com a origem: ${error?.message ?? error}`);
    }
  }

  /**
   * Toma a trava se ela estiver abandonada — ver TRAVA_VENCIDA_MS.
   *
   * Uma função morta por tempo não executa `catch` nem `finally`, então nada no
   * próprio sync consegue liberar a trava que ela deixou. Sem esta recuperação,
   * uma única queda bloqueava o sync para sempre, e sem aviso nenhum.
   */
  private async recuperarTravaVencida(): Promise<boolean> {
    const trava = await this.syncLockRepository.findLock();
    // Liberada entre o tryAcquire e esta leitura: tenta de novo, sem recuperar nada.
    if (!trava) return this.syncLockRepository.tryAcquire();

    const idadeMs = Date.now() - new Date(trava.lockedAt).getTime();
    if (idadeMs < TRAVA_VENCIDA_MS) return false;

    const liberou = await this.syncLockRepository.releaseIfOlderThan(
      new Date(Date.now() - TRAVA_VENCIDA_MS),
    );
    // Outra instância chegou primeiro e já recuperou: deixa com ela.
    if (!liberou) return false;

    const minutos = Math.round(idadeMs / 60000);
    if (trava.syncRunId) {
      const abandonada = await this.syncRunsRepository.findById(trava.syncRunId);
      if (abandonada?.status === 'RUNNING') {
        await this.syncRunsRepository.finish(abandonada.id, {
          status: 'FAILED',
          errorMessage:
            `Abandonada: a instância morreu sem liberar a trava (provável limite de tempo da ` +
            `função). Encontrada ${minutos} min depois e encerrada pela execução seguinte.`,
        });
      }
    }

    this.logger.warn(`Trava do sync abandonada há ${minutos} min foi recuperada.`);
    this.notificar(
      'WARNING',
      'Sincronização travada foi recuperada',
      `A carga de inadimplentes anterior morreu sem terminar e segurou a trava por ${minutos} min. ` +
        `A trava foi liberada e uma nova carga começou agora.`,
    );

    return this.syncLockRepository.tryAcquire();
  }

  /**
   * Avisa quem administra o sistema. Nunca lança: o aviso é para quem precisa
   * saber, e não pode ele mesmo derrubar o sync nem mascarar o erro original.
   */
  private notificar(tipo: string, titulo: string, mensagem: string): void {
    this.notifications
      ?.notifyManagers(tipo, titulo, mensagem, ['ADMIN', 'DEV'], '/settings')
      .catch((err: any) => this.logger.error(`Falha ao notificar: ${err?.message}`));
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
        // Histórico pago: a origem não informa data nem valor pago — vale o da parcela.
        ...(installment.status === 'PAID' && { paidAmount: installment.amount }),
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

  /**
   * Aluno carregado só pelo nome (sem e-mail nem telefone na origem) que depois
   * aparece em `inadimplentes`, agora com contato: em vez de nascer um segundo
   * cadastro, o que existe ganha o e-mail e o telefone. Só quando o nome aponta
   * para UM cadastro sem contato — com dois, não dá para saber qual é.
   *
   * Grupo também sem contato (aluno novo só pelo nome, com mais de uma dívida):
   * usa o cadastro que a primeira dívida dele criou nesta mesma carga.
   */
  private async adotarCadastroSemContato(
    group: GroupedInadimplenteTitle,
    semContato: CadastrosSemContato,
  ): Promise<{ id: string; country?: string | null } | null> {
    const { email, phone, name } = group.customerIdentity;
    const nome = personNameKey(name);
    const candidatos = semContato.get(nome);
    if (!candidatos || candidatos.length !== 1) return null;
    const [{ id }] = candidatos;
    if (!email && !phone) return this.customersRepository.findBasicById(id);
    await this.customersRepository.update(id, { email, phone });
    // Já tem contato: não pode ser adotado de novo por outro grupo desta carga.
    semContato.delete(nome);
    return this.customersRepository.findBasicById(id);
  }

  private async createCustomerAndTitle(
    group: GroupedInadimplenteTitle,
    newInstallments: InstallmentDraft[],
    syncRunId: string,
    ledger: SyncSourceRecordInput[],
    semContato: CadastrosSemContato = new Map(),
  ) {
    const { customerId } = group.customerIdentity;
    // Identidade veio do nome (attachByStudentName): o cadastro já é conhecido,
    // tenha ele e-mail ou não.
    let customer: { id: string; country?: string | null } | null = customerId
      ? await this.customersRepository.findBasicById(customerId)
      : null;
    if (!customer) {
      customer = await this.customersRepository.findByIdentity({
        email: group.customerIdentity.email ?? undefined,
        phone: group.customerIdentity.phone ?? undefined,
      });
    }
    if (!customer) customer = await this.adotarCadastroSemContato(group, semContato);
    // A origem não tem país: sai do DDI do telefone (ver country-from-phone.ts).
    // Aluno já existente só ganha país se ainda não tiver — nunca sobrescreve.
    const country = countryFromPhone(group.customerIdentity.phone);
    if (!customer) {
      customer = await this.customersRepository.create({
        name: group.customerIdentity.name,
        email: group.customerIdentity.email,
        phone: group.customerIdentity.phone,
        tag: group.customerIdentity.profile,
        country,
      });
      // Cadastro só pelo nome: as outras dívidas do mesmo aluno nesta carga
      // (e uma eventual linha dele em `inadimplentes`) precisam achá-lo.
      if (!group.customerIdentity.email && !group.customerIdentity.phone) {
        const nome = personNameKey(group.customerIdentity.name);
        if (nome && !semContato.has(nome)) semContato.set(nome, [{ id: customer.id }]);
      }
    } else if (!customer.country && country) {
      await this.customersRepository.update(customer.id, { country });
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
        ...(installment.status === 'PAID' && { paidAmount: installment.amount }),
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
