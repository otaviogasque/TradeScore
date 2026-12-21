import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { Prisma, SyncRecordAction } from '@prisma/client';
import { syncFinancialTitleStatuses } from '../../negotiations/domain/negotiation-installments';
import { tabela } from '../../../infra/prisma/schema-qualificado';
import type { OpenAtSource, PaidAtSource } from './bigquery-inadimplentes.adapter';

export interface SyncSourceRecordInput {
  syncRunId: string;
  sourceSystem: string;
  externalId: string;
  externalGroupId?: string | null;
  action: SyncRecordAction;
  financialTitleId?: string | null;
  installmentId?: string | null;
  rawPayload: any;
  errorMessage?: string | null;
}

// Postgres/Prisma limitam o total de bind variables por query (~32767). Uma
// carga inicial facilmente supera isso num único IN (...) — ex.: 84979
// installments válidos numa massa real. Processar em lotes evita o erro
// "too many bind variables in prepared statement".
const IN_CLAUSE_BATCH_SIZE = 20000;
// SyncSourceRecordInput tem 9 campos — cada um vira uma bind variable por
// linha em createMany, então 3000 linhas (~27000 binds) fica com folga
// segura abaixo do limite do Postgres/Prisma.
const CREATE_MANY_BATCH_SIZE = 3000;
// Parcelas por transação na baixa das pagas na origem. Cada título afetado é
// recalculado dentro da transação (3 consultas); 100 fica longe do timeout.
const MARK_PAID_TX_BATCH_SIZE = 100;

const OPEN_STATUSES = ['PENDING', 'OVERDUE'] as const;

/**
 * Trava contra origem quebrada na reconciliação das parcelas a vencer: se
 * "sumiu" mais que isto das que acompanhamos, o problema é a carga do ETL
 * (tabela pela metade), não troca de plano — nada é cancelado. Medido em
 * 13/11/2026: 309 de ~19 mil (1,6%).
 */
const MAX_VANISHED_FRACTION = 0.1;

/**
 * Trava da reabertura de parcelas (reopenUnpaidAtSource): mais que isto de uma
 * vez é carga quebrada da origem (coluna `pago` vindo vazia, por exemplo), não
 * baixa desfeita pelo financeiro — nada é reaberto. Medido em 07/12/2026: 9.
 */
export const MAX_REOPEN_PER_RUN = 200;

/**
 * A mesma trava para as VENCIDAS (reconcileOverdueWithSource), mais apertada:
 * aqui cancelar tira dívida que está sendo cobrada. Medido em 17/12/2026: 1.387
 * de ~97 mil (1,4%), com o acumulado de meses; o normal do dia é bem menos.
 */
export const MAX_VANISHED_OVERDUE_FRACTION = 0.05;

/** Parcela criada pelo sync, com o estado dela aqui — ver findTracked. */
export interface TrackedInstallment {
  externalId: string;
  id: string;
  financialTitleId: string;
  customerId: string;
  amount: number;
  dueDate: Date;
  status: string;
  titleStatus: string;
  /** Coberta por negociação daqui ou com comprovante validado: a origem não manda nela. */
  locked: boolean;
}

export interface OverdueReconciliation {
  /** Parcelas vencidas que este sync acompanha (base da trava). */
  tracked: number;
  /** Vencimento (e valor) trocados para os da origem. */
  rescheduled: number;
  /** Sumiram das duas tabelas da origem e foram canceladas. */
  cancelled: number;
  /** Quantas sumiram da origem (canceladas ou não). */
  vanished: number;
  /** Das que sumiram, as de aluno sem mais nenhuma parcela na origem: não são canceladas. */
  withoutTrace: number;
  /** true quando a trava impediu o cancelamento. */
  cancelSkipped: boolean;
}

export interface UpcomingReconciliation {
  /** Parcelas a vencer que este sync acompanha (base da trava). */
  tracked: number;
  /** Valor e/ou vencimento trocados para os da origem. */
  updated: number;
  /** Sumiram da origem e foram canceladas. */
  cancelled: number;
  /** Quantas sumiram da origem (canceladas ou não). */
  vanished: number;
  /** true quando a trava de MAX_VANISHED_FRACTION impediu o cancelamento. */
  cancelSkipped: boolean;
}

function dateKey(value: Date | string): string {
  return new Date(value).toISOString().slice(0, 10);
}

/** Mesmo valor ao centavo. Valor ausente na origem nunca "bate". */
function sameCents(a: number | null | undefined, b: number): boolean {
  if (a == null || !Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.round(a * 100) === Math.round(b * 100);
}

/**
 * Até quanto ACIMA do valor da parcela o pago na origem ainda é "a parcela com
 * multa e juros". Medido em 28/11/2026 nas 264 abertas aqui que a origem dá como
 * pagas por valor maior (sem marca de renegociação): 198 até 10%, 8 de 10–30%,
 * 6 de 30–60% e 52 acima de 60% — essas últimas não têm cara de juros e ficam
 * de fora (contam em amountMismatch).
 */
export const MAX_LATE_PAYMENT_SURCHARGE = 0.3;

/**
 * A linha paga na origem quita a parcela daqui?
 *
 *  - mesmo valor, ao centavo: sim (a regra de sempre);
 *  - valor MAIOR, até MAX_LATE_PAYMENT_SURCHARGE acima: sim, é a parcela paga
 *    atrasada, com multa e juros — desde que a linha não esteja marcada como
 *    renegociação (aí é entrada de acordo reaproveitando o id, que pode ter
 *    qualquer valor);
 *  - valor MAIOR, qualquer que seja, quando a linha é um pagamento agrupado
 *    ("pgto parcelas X e Y", ver PaidAtSource.groupedPayment): sim, o valor é a
 *    soma das parcelas quitadas. As outras somem da origem e saem por
 *    reconcileOverdueWithSource / reconcileUpcomingWithSource;
 *  - valor MENOR só por arredondamento (arredondamentoAceito): sim;
 *  - valor MENOR além disso: nunca. É o caso da entrada de acordo (parcela de R$ 498,11
 *    que virou "renegociação" de R$ 298,80): baixar tiraria do acordo uma
 *    dívida que existe.
 */
export function paidAtSourceSettles(
  paid: { amount: number | null | undefined; renegotiation?: boolean; groupedPayment?: boolean },
  installmentAmount: number,
): boolean {
  if (sameCents(paid.amount, installmentAmount)) return true;
  if (paid.renegotiation) return false;
  if (paid.amount == null || !Number.isFinite(paid.amount) || !Number.isFinite(installmentAmount)) return false;
  const pagoCentavos = Math.round(paid.amount * 100);
  const aquiCentavos = Math.round(installmentAmount * 100);
  if (aquiCentavos <= 0) return false;
  if (pagoCentavos < aquiCentavos) return aquiCentavos - pagoCentavos <= arredondamentoAceito(aquiCentavos);
  if (paid.groupedPayment) return true;
  return pagoCentavos <= Math.round(aquiCentavos * (1 + MAX_LATE_PAYMENT_SURCHARGE));
}

/**
 * Diferença de arredondamento aceita quando a origem dá a parcela como paga por
 * POUCO menos: o Financeiro divide o total do plano e arredonda as parcelas de
 * outro jeito (ex.: R$ 498,00 lá, R$ 498,11 aqui; R$ 30,41 lá, R$ 30,43 aqui).
 * Em 18/12/2026, 11 vencidas pagas lá ficavam em aberto aqui por 1 a 11
 * centavos. Até 0,1% da parcela (mínimo 2 centavos, máximo R$ 1,00) — longe da
 * entrada de acordo, que fica dezenas de % abaixo.
 */
function arredondamentoAceito(aquiCentavos: number): number {
  return Math.min(100, Math.max(2, Math.round(aquiCentavos * 0.001)));
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

@Injectable()
export class SyncSourceRecordsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createMany(records: SyncSourceRecordInput[]) {
    if (records.length === 0) return { count: 0 };
    let count = 0;
    for (const batch of chunk(records, CREATE_MANY_BATCH_SIZE)) {
      const result = await this.prisma.syncSourceRecord.createMany({ data: batch });
      count += result.count;
    }
    return { count };
  }

  /** externalIds já processados com sucesso em qualquer execução anterior — base da idempotência por linha. */
  /** Parcelas criadas pelo sync para estes ids de origem (só as que ainda existem). */
  private async installmentIdsFor(sourceSystem: string, externalIds: string[]): Promise<string[]> {
    const ids: string[] = [];
    for (const lote of chunk(externalIds, IN_CLAUSE_BATCH_SIZE)) {
      const rows = await this.prisma.syncSourceRecord.findMany({
        where: { sourceSystem, externalId: { in: lote }, action: 'CREATED', installmentId: { not: null } },
        select: { installmentId: true },
      });
      for (const r of rows) if (r.installmentId) ids.push(r.installmentId);
    }
    return ids;
  }

  /**
   * Parcela futura (PENDING, vinda de parcelas_recebimento) que passou a constar
   * em `inadimplentes` venceu: vira OVERDUE. O sync só acrescenta parcela nova —
   * sem isto ela ficaria PENDING para sempre, fora do valor vencido do aluno.
   * Só mexe em PENDING: parcela renegociada, paga ou cancelada fica como está.
   */
  async promotePendingToOverdue(
    sourceSystem: string,
    externalIds: string[],
    tracked?: TrackedInstallment[],
  ): Promise<number> {
    // Com a lista do começo da carga (findTracked), não volta ao ledger: eram
    // ~50 s procurando 95 mil ids para achar ~300 pendentes (17/12/2026).
    let installmentIds: string[];
    if (tracked) {
      const vencidas = new Set(externalIds);
      installmentIds = tracked.filter((t) => t.status === 'PENDING' && vencidas.has(t.externalId)).map((t) => t.id);
    } else {
      installmentIds = await this.installmentIdsFor(sourceSystem, externalIds);
    }
    let total = 0;
    for (const lote of chunk(installmentIds, IN_CLAUSE_BATCH_SIZE)) {
      const { count } = await this.prisma.installment.updateMany({
        where: { id: { in: lote }, status: 'PENDING', deletedAt: null },
        data: { status: 'OVERDUE' },
      });
      total += count;
    }
    return total;
  }

  /**
   * Dá baixa (PAID) nas parcelas ainda em aberto aqui — PENDING ou OVERDUE — que
   * a origem dá como pagas, e recalcula o título com a mesma regra da baixa por
   * negociação. Sem isto, a parcela paga na origem continuava contando como
   * dívida e aparecia para negociar (ver fetchPaidAtSource).
   *
   * Só baixa quando o VALOR da origem bate com o da parcela, ao centavo. Ao
   * renegociar, o financeiro reaproveita a linha da parcela antiga para a
   * entrada do acordo: mesmo id, `pago`, mas outro valor (caso real: parcela 3
   * de R$ 498,11 virou "<aluno> - renegociação" de R$ 298,80). Essa parcela NÃO
   * foi paga; baixá-la tiraria do acordo uma dívida que existe. Valor diferente
   * fica como está e só entra na contagem `amountMismatch`.
   *
   * Exceção (28/11/2026): pago MAIOR, até 30% acima e sem marca de
   * renegociação, é a parcela paga com multa e juros — e baixa. Ver
   * paidAtSourceSettles. Até então a parcela paga atrasada ficava vencida aqui
   * para sempre.
   *
   * Parcela RENEGOTIATED, PAID ou CANCELLED não é tocada: o filtro de status vai
   * dentro do próprio UPDATE, então uma negociação criada no meio do caminho
   * (que marca as parcelas RENEGOTIATED sob FOR UPDATE) vence a corrida.
   *
   * `limit` é o teto de baixas por carga: cada título recalculado custa algumas
   * consultas, e a carga roda perto do limite de 300 s da função.
   */
  async markPaidAtSource(
    sourceSystem: string,
    paidAtSource: PaidAtSource[],
    options: { limit?: number } = {},
  ): Promise<{ paid: number; amountMismatch: number }> {
    const limit = options.limit ?? Infinity;
    const valorNaOrigem = new Map<string, PaidAtSource>();
    for (const p of paidAtSource) valorNaOrigem.set(p.externalId, p);

    // 1. Quais delas ainda estão em aberto aqui, e quitadas pela linha paga.
    const aBaixar = new Map<string, string>(); // installmentId -> financialTitleId
    let amountMismatch = 0;
    for (const lote of chunk([...valorNaOrigem.keys()], IN_CLAUSE_BATCH_SIZE)) {
      const abertas = await this.prisma.syncSourceRecord.findMany({
        where: {
          sourceSystem,
          externalId: { in: lote },
          action: 'CREATED',
          installment: { status: { in: [...OPEN_STATUSES] }, deletedAt: null },
        },
        select: { externalId: true, installment: { select: { id: true, amount: true, financialTitleId: true } } },
      });
      for (const { externalId, installment } of abertas) {
        if (!installment || aBaixar.has(installment.id)) continue;
        const pago = valorNaOrigem.get(externalId);
        if (!pago || !paidAtSourceSettles(pago, Number(installment.amount))) {
          amountMismatch++;
          continue;
        }
        aBaixar.set(installment.id, installment.financialTitleId);
      }
    }

    // 2. Baixa em transações curtas: uma transação só com milhares de parcelas e
    // títulos estouraria o timeout dela.
    const installmentIds = [...aBaixar.keys()].slice(0, Number.isFinite(limit) ? limit : undefined);
    let paid = 0;
    for (const lote of chunk(installmentIds, MARK_PAID_TX_BATCH_SIZE)) {
      paid += await this.prisma.$transaction(async (tx) => {
        // paidAmount = amount da própria linha: a origem não informa valor pago
        // separado, e o valor já foi conferido acima.
        const baixadas = await tx.$queryRaw<{ financialTitleId: string }[]>`
          UPDATE ${tabela('installments')}
             SET status = 'PAID', "paidAmount" = amount, "paidAt" = now(), "updatedAt" = now()
           WHERE id = ANY(${lote}) AND status IN ('PENDING', 'OVERDUE') AND "deletedAt" IS NULL
          RETURNING "financialTitleId"
        `;
        await syncFinancialTitleStatuses(tx, [...new Set(baixadas.map((b) => b.financialTitleId))]);
        return baixadas.length;
      }, { timeout: 60_000 });
    }
    return { paid, amountMismatch };
  }

  /**
   * Parcela em aberto aqui cuja linha, na origem, o financeiro REAPROVEITOU como
   * entrada de uma renegociação feita direto no Financeiro: mesmo id, `pago`,
   * anotada como renegociação e com outro valor (ver paidAtSourceSettles).
   *
   * A parcela original não existe mais na origem — foi substituída pelo acordo,
   * cujas parcelas novas entram pela importação normal. Mantê-la em aberto aqui
   * deixava o aluno devendo duas vezes (a parcela antiga e o acordo). Decisão de
   * 28/11/2026: CANCELLED (fica no histórico como cancelada, fora da dívida), com
   * o motivo gravado no ledger (UPDATED + errorMessage) para auditoria — dá para
   * listar e desfazer pelo ledger.
   *
   * Medido em 28/11/2026: 292 parcelas nessa situação, R$ 164 mil.
   *
   * Mesmas garantias da baixa: só PENDING/OVERDUE (parcela coberta por
   * negociação do TradeScore está RENEGOTIATED e não é tocada; o filtro vai no
   * próprio UPDATE, então a negociação criada no meio do caminho vence), lotes
   * curtos e `limit` por carga.
   */
  async cancelReplacedByRenegotiationAtSource(
    sourceSystem: string,
    paidAtSource: PaidAtSource[],
    syncRunId: string,
    options: { limit?: number } = {},
  ): Promise<{ cancelled: number }> {
    const limit = options.limit ?? Infinity;
    const reaproveitadas = new Map<string, PaidAtSource>();
    for (const p of paidAtSource) if (p.renegotiation) reaproveitadas.set(p.externalId, p);
    if (reaproveitadas.size === 0) return { cancelled: 0 };

    const aCancelar: Array<{ id: string; financialTitleId: string; externalId: string; pago: PaidAtSource }> = [];
    const vistas = new Set<string>();
    for (const lote of chunk([...reaproveitadas.keys()], IN_CLAUSE_BATCH_SIZE)) {
      const abertas = await this.prisma.syncSourceRecord.findMany({
        where: {
          sourceSystem,
          externalId: { in: lote },
          action: 'CREATED',
          installment: { status: { in: [...OPEN_STATUSES] }, deletedAt: null },
        },
        select: { externalId: true, installment: { select: { id: true, amount: true, financialTitleId: true } } },
      });
      for (const { externalId, installment } of abertas) {
        if (!installment || vistas.has(installment.id)) continue;
        vistas.add(installment.id);
        const pago = reaproveitadas.get(externalId)!;
        // Mesmo valor = a própria parcela paga (a baixa cuida); só a linha que
        // mudou de valor foi reaproveitada.
        if (paidAtSourceSettles(pago, Number(installment.amount))) continue;
        aCancelar.push({ id: installment.id, financialTitleId: installment.financialTitleId, externalId, pago });
      }
    }

    let cancelled = 0;
    const alvo = aCancelar.slice(0, Number.isFinite(limit) ? limit : undefined);
    for (const lote of chunk(alvo, MARK_PAID_TX_BATCH_SIZE)) {
      const feitos = await this.prisma.$transaction(async (tx) => {
        const canceladas: typeof lote = [];
        for (const item of lote) {
          const { count } = await tx.installment.updateMany({
            where: { id: item.id, status: { in: [...OPEN_STATUSES] }, deletedAt: null },
            data: { status: 'CANCELLED' },
          });
          if (count) canceladas.push(item);
        }
        const titulos = [...new Set(canceladas.map((c) => c.financialTitleId))];
        for (const financialTitleId of titulos) {
          const soma = await tx.installment.aggregate({
            where: { financialTitleId, deletedAt: null, status: { not: 'CANCELLED' } },
            _sum: { amount: true },
          });
          await tx.financialTitle.update({ where: { id: financialTitleId }, data: { totalAmount: soma._sum.amount ?? 0 } });
        }
        await syncFinancialTitleStatuses(tx, titulos);
        if (canceladas.length) {
          await tx.syncSourceRecord.createMany({
            data: canceladas.map((c) => ({
              syncRunId,
              sourceSystem,
              externalId: c.externalId,
              action: 'UPDATED' as SyncRecordAction,
              financialTitleId: c.financialTitleId,
              installmentId: c.id,
              rawPayload: { externalId: c.externalId, amountAtSource: c.pago.amount, renegotiation: true },
              errorMessage: 'Parcela cancelada: substituída por renegociação feita no Financeiro (linha reaproveitada como entrada do acordo).',
            })),
          });
        }
        return canceladas.length;
      }, { timeout: 60_000 });
      cancelled += feitos;
    }
    return { cancelled };
  }

  /**
   * Parcela que este sistema deu como PAGA só porque o Financeiro disse, e que o
   * Financeiro voltou a dar como em aberto (a baixa foi desfeita lá depois).
   * Até 07/12/2026 o sync só andava num sentido (aberta → paga) e a parcela
   * ficava paga aqui para sempre. Medido em 07/12: 9 parcelas, R$ 10,7 mil.
   *
   * Reabre (PENDING, ou OVERDUE se já venceu), limpa paidAt/paidAmount e grava o
   * motivo no ledger (UPDATED + errorMessage), como o cancelamento por
   * renegociação faz.
   *
   * Só mexe no que a baixa veio da origem. Fica como está:
   *  - parcela coberta por negociação do TradeScore (o acordo manda);
   *  - parcela com comprovante de parcela validado aqui;
   *  - valor diferente do da origem (pode ser outra coisa reaproveitando o id).
   *
   * Trava: mais que MAX_REOPEN_PER_RUN de uma vez é carga quebrada da origem,
   * não baixa desfeita — nada é reaberto e o retorno avisa.
   */
  async reopenUnpaidAtSource(
    sourceSystem: string,
    open: OpenAtSource[],
    syncRunId: string,
    options: { today?: Date; tracked?: TrackedInstallment[] } = {},
  ): Promise<{ reopened: number; candidates: number; amountMismatch: number; reopenSkipped: boolean }> {
    const today = options.today ?? new Date();
    const inicioDeHoje = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const emAberto = new Map(open.map((o) => [o.externalId, o]));
    if (emAberto.size === 0) return { reopened: 0, candidates: 0, amountMismatch: 0, reopenSkipped: true };

    const alvo: Array<{ id: string; financialTitleId: string; externalId: string; dueDate: Date; amountAtSource: number }> = [];
    const vistas = new Set<string>();
    let amountMismatch = 0;
    const conferir = (
      externalId: string,
      installment: { id: string; financialTitleId: string; amount: unknown; dueDate: Date } | null,
    ) => {
      if (!installment || vistas.has(installment.id)) return;
      vistas.add(installment.id);
      const naOrigem = emAberto.get(externalId)!;
      if (!sameCents(naOrigem.amount, Number(installment.amount))) {
        amountMismatch++;
        return;
      }
      alvo.push({
        id: installment.id,
        financialTitleId: installment.financialTitleId,
        externalId,
        dueDate: installment.dueDate,
        amountAtSource: naOrigem.amount as number,
      });
    };

    // Com a lista do começo da carga (findTracked), não volta ao ledger (~40 s).
    // O UPDATE abaixo confere status, negociação e comprovante de novo.
    for (const t of options.tracked ?? []) {
      if (t.status === 'PAID' && !t.locked && emAberto.has(t.externalId)) conferir(t.externalId, t);
    }
    for (const lote of options.tracked ? [] : chunk([...emAberto.keys()], IN_CLAUSE_BATCH_SIZE)) {
      const pagas = await this.prisma.syncSourceRecord.findMany({
        where: {
          sourceSystem,
          externalId: { in: lote },
          action: 'CREATED',
          installment: {
            status: 'PAID',
            deletedAt: null,
            negotiationCoverage: { none: {} },
            receipts: { none: { status: 'VALIDATED', deletedAt: null } },
            financialTitle: { deletedAt: null },
          },
        },
        select: { externalId: true, installment: { select: { id: true, amount: true, dueDate: true, financialTitleId: true } } },
      });
      for (const { externalId, installment } of pagas) conferir(externalId, installment);
    }

    if (alvo.length > MAX_REOPEN_PER_RUN) {
      return { reopened: 0, candidates: alvo.length, amountMismatch, reopenSkipped: true };
    }

    let reopened = 0;
    for (const lote of chunk(alvo, MARK_PAID_TX_BATCH_SIZE)) {
      reopened += await this.prisma.$transaction(async (tx) => {
        const reabertas: typeof lote = [];
        for (const item of lote) {
          // Filtro de status e de cobertura no próprio UPDATE: negociação ou
          // comprovante criados no meio do caminho vencem a corrida.
          const { count } = await tx.installment.updateMany({
            where: {
              id: item.id,
              status: 'PAID',
              deletedAt: null,
              negotiationCoverage: { none: {} },
              receipts: { none: { status: 'VALIDATED', deletedAt: null } },
            },
            data: {
              status: item.dueDate < inicioDeHoje ? 'OVERDUE' : 'PENDING',
              paidAt: null,
              paidAmount: null,
            },
          });
          if (count) reabertas.push(item);
        }
        await syncFinancialTitleStatuses(tx, [...new Set(reabertas.map((r) => r.financialTitleId))]);
        if (reabertas.length) {
          await tx.syncSourceRecord.createMany({
            data: reabertas.map((r) => ({
              syncRunId,
              sourceSystem,
              externalId: r.externalId,
              action: 'UPDATED' as SyncRecordAction,
              financialTitleId: r.financialTitleId,
              installmentId: r.id,
              rawPayload: { externalId: r.externalId, amountAtSource: r.amountAtSource, paidAtSource: false },
              errorMessage: 'Parcela reaberta: o Financeiro voltou a dar esta parcela como em aberto (baixa desfeita na origem).',
            })),
          });
        }
        return reabertas.length;
      }, { timeout: 60_000 });
    }
    return { reopened, candidates: alvo.length, amountMismatch, reopenSkipped: false };
  }

  /**
   * Alinha as parcelas A VENCER criadas pelo sync com o cronograma atual da
   * origem — o caso do upgrade/downsell, em que o financeiro reescreve o plano
   * do aluno em `parcelas_recebimento` (ver fetchOpenAtSource):
   *
   *  - id ainda em aberto na origem com outro valor ou vencimento: passa a ter
   *    o valor e o vencimento de lá;
   *  - id que não existe mais na origem (nem em aberto, nem pago, nem em
   *    `inadimplentes`): é cancelado (CANCELLED), não apagado — fica no
   *    histórico do aluno como "Cancelado".
   *
   * Só mexe no que é seguro mexer: parcela PENDING com vencimento a partir de
   * hoje, sem negociação que a cubra, em título OPEN/PARTIALLY_PAID. Vencida,
   * paga, renegociada ou em acordo fica como está — dívida vencida não se
   * reescreve por mudança de plano, e acordo fechado manda sobre a origem.
   *
   * Paga na origem não é assunto daqui (markPaidAtSource).
   */
  async reconcileUpcomingWithSource(
    sourceSystem: string,
    source: { open: OpenAtSource[]; paidIds: Iterable<string>; overdueIds: Iterable<string> },
    options: { today?: Date; limit?: number } = {},
  ): Promise<UpcomingReconciliation> {
    const today = options.today ?? new Date();
    const limit = options.limit ?? Infinity;
    const inicioDeHoje = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

    const emAberto = new Map(source.open.map((o) => [o.externalId, o]));
    const existe = new Set<string>([...emAberto.keys(), ...source.paidIds, ...source.overdueIds]);

    // Origem vazia é falha de carga, nunca "todo mundo trocou de plano".
    if (emAberto.size === 0) {
      return { tracked: 0, updated: 0, cancelled: 0, vanished: 0, cancelSkipped: true };
    }

    const acompanhadas = await this.prisma.syncSourceRecord.findMany({
      where: {
        sourceSystem,
        action: 'CREATED',
        installment: {
          status: 'PENDING',
          deletedAt: null,
          dueDate: { gte: inicioDeHoje },
          negotiationCoverage: { none: {} },
          financialTitle: { deletedAt: null, status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
        },
      },
      select: {
        externalId: true,
        installment: { select: { id: true, amount: true, dueDate: true, financialTitleId: true } },
      },
    });

    const atualizar: Array<{ id: string; financialTitleId: string; amount: number; dueDate: Date }> = [];
    const cancelar: Array<{ id: string; financialTitleId: string }> = [];
    const vistas = new Set<string>();
    for (const { externalId, installment } of acompanhadas) {
      if (!installment || vistas.has(installment.id)) continue;
      vistas.add(installment.id);

      const naOrigem = emAberto.get(externalId);
      if (!naOrigem) {
        if (!existe.has(externalId)) cancelar.push({ id: installment.id, financialTitleId: installment.financialTitleId });
        continue;
      }
      const valorAqui = Number(installment.amount);
      const valorLa = naOrigem.amount != null && Number.isFinite(naOrigem.amount) ? naOrigem.amount : valorAqui;
      const vencimentoLa = naOrigem.dueDate ?? dateKey(installment.dueDate);
      if (Math.round(valorLa * 100) === Math.round(valorAqui * 100) && vencimentoLa === dateKey(installment.dueDate)) {
        continue;
      }
      atualizar.push({
        id: installment.id,
        financialTitleId: installment.financialTitleId,
        amount: valorLa,
        dueDate: new Date(vencimentoLa),
      });
    }

    const cancelSkipped = cancelar.length > vistas.size * MAX_VANISHED_FRACTION;
    const teto = Number.isFinite(limit) ? limit : undefined;
    const aAtualizar = atualizar.slice(0, teto);
    const aCancelar = cancelSkipped ? [] : cancelar.slice(0, teto);

    type Mudanca = { tipo: 'atualizar'; item: (typeof atualizar)[number] } | { tipo: 'cancelar'; item: (typeof cancelar)[number] };
    const mudancas: Mudanca[] = [
      ...aAtualizar.map((item) => ({ tipo: 'atualizar' as const, item })),
      ...aCancelar.map((item) => ({ tipo: 'cancelar' as const, item })),
    ];

    let updated = 0;
    let cancelled = 0;
    for (const lote of chunk(mudancas, MARK_PAID_TX_BATCH_SIZE)) {
      const r = await this.prisma.$transaction(async (tx) => {
        let u = 0;
        let c = 0;
        const titulos = new Set<string>();
        for (const m of lote) {
          // O filtro de status vai no próprio UPDATE: negociação criada no meio
          // do caminho (marca RENEGOTIATED) ou baixa vence a corrida.
          const { count } = await tx.installment.updateMany({
            where: { id: m.item.id, status: 'PENDING', deletedAt: null },
            data:
              m.tipo === 'atualizar'
                ? { amount: m.item.amount, dueDate: m.item.dueDate }
                : { status: 'CANCELLED' },
          });
          if (!count) continue;
          titulos.add(m.item.financialTitleId);
          if (m.tipo === 'atualizar') u++;
          else c++;
        }
        for (const financialTitleId of titulos) {
          const soma = await tx.installment.aggregate({
            where: { financialTitleId, deletedAt: null, status: { not: 'CANCELLED' } },
            _sum: { amount: true },
          });
          await tx.financialTitle.update({
            where: { id: financialTitleId },
            data: { totalAmount: soma._sum.amount ?? 0 },
          });
        }
        await syncFinancialTitleStatuses(tx, [...titulos]);
        return { u, c };
      }, { timeout: 60_000 });
      updated += r.u;
      cancelled += r.c;
    }

    return { tracked: vistas.size, updated, cancelled, vanished: cancelar.length, cancelSkipped };
  }

  /**
   * Parcelas criadas pelo sync que ainda podem mudar pela origem (vencidas, a
   * vencer e pagas), com o estado delas aqui. Uma leitura só, usada por
   * promotePendingToOverdue, reopenUnpaidAtSource e reconcileOverdueWithSource.
   *
   * Roda no COMEÇO da carga, enquanto ela espera o BigQuery: são ~150 mil linhas
   * cruzadas com o ledger, e o disco do banco leva de 4 a 65 s nisso (medido em
   * 17/12/2026). Cada etapa fazer a sua estourava os 300 s da função. Como a foto
   * tem minutos, todo UPDATE que a usa confere o estado de novo.
   */
  async findTracked(sourceSystem: string): Promise<TrackedInstallment[]> {
    const linhas = await this.prisma.$queryRaw<Array<Omit<TrackedInstallment, 'amount'> & { amount: unknown }>>`
      SELECT r."externalId", i.id, i."financialTitleId", f."customerId", i.amount, i."dueDate",
             i.status::text AS status, f.status::text AS "titleStatus",
             (EXISTS (SELECT 1 FROM ${tabela('negotiation_installments')} n WHERE n."installmentId" = i.id)
              OR EXISTS (SELECT 1 FROM ${tabela('receipts')} c
                          WHERE c."installmentId" = i.id AND c.status = 'VALIDATED' AND c."deletedAt" IS NULL)) AS locked
        FROM ${tabela('installments')} i
        JOIN ${tabela('financial_titles')} f ON f.id = i."financialTitleId"
        JOIN ${tabela('sync_source_records')} r ON r."installmentId" = i.id
       WHERE i.status IN ('OVERDUE', 'PENDING', 'PAID') AND i."deletedAt" IS NULL AND f."deletedAt" IS NULL
         AND r."sourceSystem" = ${sourceSystem} AND r.action = 'CREATED'
    `;
    return linhas
      .map((l) => ({ ...l, amount: Number(l.amount) }))
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime() || a.id.localeCompare(b.id));
  }

  /**
   * Alinha as parcelas VENCIDAS (OVERDUE) criadas pelo sync com a origem — a
   * metade que reconcileUpcomingWithSource não cobre. Até 17/12/2026 a parcela
   * que já tinha vencido aqui nunca mais era revista, e ficava vencida para
   * sempre quando o financeiro:
   *
   *  - renegociava, trocava o plano ou somava várias parcelas num pagamento só:
   *    as antigas são apagadas da origem → CANCELLED aqui;
   *  - passava a parcela para outra data (ex.: "pgto parcela 17/11 - cartao",
   *    que cai no mês seguinte) → vencimento e valor de lá, e volta a PENDING se
   *    a data nova ainda não chegou.
   *
   * "Sumiu" exige ausência nas DUAS tabelas: em 17/12/2026, 15.731 vencidas
   * estavam em `inadimplentes` e não em `parcelas_recebimento`, e são dívida.
   *
   * Aluno que sumiu INTEIRO da origem (nenhuma outra parcela dele lá, nem paga)
   * não é cancelado: não há acordo nem pagamento que explique, e pode ser
   * cadastro refeito. Só conta em `withoutTrace` (17/12/2026: 85 alunos).
   *
   * `tracked` vem de findTracked, lida minutos antes: por isso cada
   * UPDATE confere de novo status, negociação e comprovante. Só o valor mudou, com a mesma data: fica
   * como está. Paga na origem é assunto de markPaidAtSource.
   *
   * Tudo vai para o ledger (UPDATED + errorMessage) com os valores anteriores,
   * para auditar e desfazer.
   */
  async reconcileOverdueWithSource(
    sourceSystem: string,
    tracked: TrackedInstallment[],
    source: { open: OpenAtSource[]; paidIds: Iterable<string>; overdueIds: Iterable<string> },
    syncRunId: string,
    options: { today?: Date; limit?: number } = {},
  ): Promise<OverdueReconciliation> {
    const today = options.today ?? new Date();
    const inicioDeHoje = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const teto = options.limit != null && Number.isFinite(options.limit) ? options.limit : undefined;

    const emAberto = new Map(source.open.map((o) => [o.externalId, o]));
    const pagas = new Set(source.paidIds);
    const vencidasLa = new Set(source.overdueIds);
    // Qualquer uma das listas vazia é falha de carga: sem ela não dá para
    // afirmar que uma parcela sumiu.
    if (emAberto.size === 0 || pagas.size === 0 || vencidasLa.size === 0) {
      return { tracked: 0, rescheduled: 0, cancelled: 0, vanished: 0, withoutTrace: 0, cancelSkipped: true };
    }

    const porParcela = new Map<string, TrackedInstallment[]>();
    for (const item of tracked) {
      // PENDING com a data já passada também é "vencida" para este fim: ela só
      // vira OVERDUE quando aparece em `inadimplentes`, e se sumiu da origem antes
      // disso nunca aparece — reconcileUpcomingWithSource só olha de hoje em
      // diante. Em 18/12/2026 eram 40 parcelas presas assim.
      const vencida = item.status === 'OVERDUE' || (item.status === 'PENDING' && item.dueDate < inicioDeHoje);
      if (!vencida || item.locked) continue;
      if (item.titleStatus !== 'OPEN' && item.titleStatus !== 'PARTIALLY_PAID') continue;
      const lista = porParcela.get(item.id);
      if (lista) lista.push(item);
      else porParcela.set(item.id, [item]);
    }

    const existe = (id: string) => emAberto.has(id) || pagas.has(id) || vencidasLa.has(id);
    const sumidas: TrackedInstallment[] = [];
    const reagendar: Array<TrackedInstallment & { novoValor: number; novoVencimento: Date }> = [];
    for (const itens of porParcela.values()) {
      // Parcela com mais de um registro de origem só "sumiu" se todos sumiram.
      if (itens.every((i) => !existe(i.externalId))) {
        sumidas.push(itens[0]);
        continue;
      }
      if (itens.length > 1) continue;
      const [item] = itens;
      const naOrigem = emAberto.get(item.externalId);
      if (!naOrigem?.dueDate || naOrigem.dueDate === dateKey(item.dueDate)) continue;
      reagendar.push({
        ...item,
        novoValor: naOrigem.amount != null && Number.isFinite(naOrigem.amount) ? naOrigem.amount : item.amount,
        novoVencimento: new Date(naOrigem.dueDate),
      });
    }

    const acompanhadas = porParcela.size;
    const cancelSkipped = sumidas.length > acompanhadas * MAX_VANISHED_OVERDUE_FRACTION;

    let cancelar: TrackedInstallment[] = [];
    if (sumidas.length && !cancelSkipped) {
      const alunos = [...new Set(sumidas.map((i) => i.customerId))];
      const parcelas = await this.prisma.$queryRaw<{ customerId: string; externalId: string }[]>`
        SELECT f."customerId", r."externalId"
          FROM ${tabela('financial_titles')} f
          JOIN ${tabela('sync_source_records')} r ON r."financialTitleId" = f.id
         WHERE f."customerId" = ANY(${alunos})
           AND r."sourceSystem" = ${sourceSystem} AND r.action = 'CREATED'
      `;
      const comRastro = new Set(parcelas.filter((x) => existe(x.externalId)).map((x) => x.customerId));
      cancelar = sumidas.filter((i) => comRastro.has(i.customerId));
    }

    let rescheduled = 0;
    for (const lote of chunk(reagendar.slice(0, teto), MARK_PAID_TX_BATCH_SIZE)) {
      rescheduled += await this.prisma.$transaction(async (tx) => {
        const feitos: typeof lote = [];
        for (const item of lote) {
          const { count } = await tx.installment.updateMany({
            where: {
              id: item.id,
              status: item.status as 'OVERDUE' | 'PENDING',
              deletedAt: null,
              negotiationCoverage: { none: {} },
              receipts: { none: { status: 'VALIDATED', deletedAt: null } },
            },
            data: {
              amount: item.novoValor,
              dueDate: item.novoVencimento,
              status: item.novoVencimento < inicioDeHoje ? 'OVERDUE' : 'PENDING',
            },
          });
          if (count) feitos.push(item);
        }
        await this.fecharCorrecaoDeVencidas(tx, sourceSystem, syncRunId, feitos, (i) => ({
          payload: { amountAtSource: i.novoValor, dueDateAtSource: dateKey(i.novoVencimento) },
          motivo: 'Parcela vencida reagendada: o vencimento mudou no Financeiro.',
        }));
        return feitos.length;
      }, { timeout: 60_000 });
    }

    let cancelled = 0;
    for (const lote of chunk(cancelar.slice(0, teto), MARK_PAID_TX_BATCH_SIZE)) {
      cancelled += await this.prisma.$transaction(async (tx) => {
        const ids = lote.map((i) => i.id);
        // Status e cobertura de novo no próprio UPDATE: negociação ou baixa
        // feita no meio do caminho vence a corrida.
        const feitas = await tx.$queryRaw<{ id: string }[]>`
          UPDATE ${tabela('installments')} i
             SET status = 'CANCELLED', "updatedAt" = now()
           WHERE i.id = ANY(${ids}) AND i.status IN ('OVERDUE', 'PENDING') AND i."deletedAt" IS NULL
             AND NOT EXISTS (SELECT 1 FROM ${tabela('negotiation_installments')} n WHERE n."installmentId" = i.id)
             AND NOT EXISTS (SELECT 1 FROM ${tabela('receipts')} c
                              WHERE c."installmentId" = i.id AND c.status = 'VALIDATED' AND c."deletedAt" IS NULL)
          RETURNING i.id
        `;
        const ok = new Set(feitas.map((f) => f.id));
        await this.fecharCorrecaoDeVencidas(tx, sourceSystem, syncRunId, lote.filter((i) => ok.has(i.id)), () => ({
          payload: { missingAtSource: true },
          motivo: 'Parcela vencida cancelada: saiu do Financeiro (renegociada, plano trocado ou quitada em pagamento agrupado).',
        }));
        return ok.size;
      }, { timeout: 60_000 });
    }

    return {
      tracked: acompanhadas,
      rescheduled,
      cancelled,
      vanished: sumidas.length,
      withoutTrace: cancelSkipped ? 0 : sumidas.length - cancelar.length,
      cancelSkipped,
    };
  }

  /** Total e status dos títulos afetados, e o registro de auditoria de cada parcela. */
  private async fecharCorrecaoDeVencidas<T extends TrackedInstallment>(
    tx: Prisma.TransactionClient,
    sourceSystem: string,
    syncRunId: string,
    itens: T[],
    descrever: (item: T) => { payload: Record<string, string | number | boolean>; motivo: string },
  ): Promise<void> {
    if (itens.length === 0) return;
    const titulos = [...new Set(itens.map((i) => i.financialTitleId))];
    for (const financialTitleId of titulos) {
      const soma = await tx.installment.aggregate({
        where: { financialTitleId, deletedAt: null, status: { not: 'CANCELLED' } },
        _sum: { amount: true },
      });
      await tx.financialTitle.update({ where: { id: financialTitleId }, data: { totalAmount: soma._sum.amount ?? 0 } });
    }
    await syncFinancialTitleStatuses(tx, titulos);
    await tx.syncSourceRecord.createMany({
      data: itens.map((i) => {
        const { payload, motivo } = descrever(i);
        return {
          syncRunId,
          sourceSystem,
          externalId: i.externalId,
          action: 'UPDATED' as SyncRecordAction,
          financialTitleId: i.financialTitleId,
          installmentId: i.id,
          rawPayload: { externalId: i.externalId, previousAmount: i.amount, previousDueDate: dateKey(i.dueDate), ...payload },
          errorMessage: motivo,
        };
      }),
    });
  }

  async findCreatedExternalIds(sourceSystem: string, externalIds: string[]): Promise<Set<string>> {
    if (externalIds.length === 0) return new Set();
    const result = new Set<string>();
    for (const batch of chunk(externalIds, IN_CLAUSE_BATCH_SIZE)) {
      const rows = await this.prisma.syncSourceRecord.findMany({
        where: { sourceSystem, externalId: { in: batch }, action: 'CREATED' },
        select: { externalId: true },
      });
      for (const row of rows) result.add(row.externalId);
    }
    return result;
  }

  /**
   * Cadastro em que cada parcela da origem foi importada (externalId →
   * customerId), pela importação mais recente. Parcela nunca importada fica fora
   * do mapa. Usado para reconhecer, na fila de alunos ativos, que a linha de
   * `inadimplentes` e o cadastro criado a partir dela são o mesmo aluno.
   */
  async findCustomerIdsByExternalIds(sourceSystem: string, externalIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    if (externalIds.length === 0) return map;
    for (const batch of chunk([...new Set(externalIds)], IN_CLAUSE_BATCH_SIZE)) {
      const rows = await this.prisma.syncSourceRecord.findMany({
        where: { sourceSystem, externalId: { in: batch }, action: 'CREATED', financialTitleId: { not: null } },
        select: { externalId: true, financialTitle: { select: { customerId: true } } },
        orderBy: { createdAt: 'desc' },
      });
      for (const row of rows) {
        const customerId = row.financialTitle?.customerId;
        if (customerId && !map.has(row.externalId)) map.set(row.externalId, customerId);
      }
    }
    return map;
  }

  /** Registros de uma run específica — base da consulta de quarentena (default: só os rejeitados). */
  async findByRun(
    syncRunId: string,
    opts?: { action?: SyncRecordAction; page?: number; limit?: number },
  ) {
    const page = opts?.page && opts.page > 0 ? opts.page : 1;
    const limit = opts?.limit && opts.limit > 0 ? opts.limit : 25;
    const where = { syncRunId, action: opts?.action ?? ('ERROR' as SyncRecordAction) };

    const [data, total] = await Promise.all([
      this.prisma.syncSourceRecord.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.syncSourceRecord.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  /** Resolve, para cada groupKey já visto, qual FinancialTitle o representa — base do "append vs. criar". */
  async findFinancialTitleIdsByGroupKeys(
    sourceSystem: string,
    groupKeys: string[],
  ): Promise<Map<string, string>> {
    if (groupKeys.length === 0) return new Map();
    const map = new Map<string, string>();
    for (const batch of chunk(groupKeys, IN_CLAUSE_BATCH_SIZE)) {
      const rows = await this.prisma.syncSourceRecord.findMany({
        where: { sourceSystem, externalGroupId: { in: batch }, financialTitleId: { not: null } },
        select: { externalGroupId: true, financialTitleId: true },
        distinct: ['externalGroupId'],
      });
      for (const row of rows) {
        if (row.externalGroupId && row.financialTitleId) map.set(row.externalGroupId, row.financialTitleId);
      }
    }
    return map;
  }
}
