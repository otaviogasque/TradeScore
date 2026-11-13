import { InadimplenteSourceRow } from './inadimplente-source-row';
import {
  CompositeAttributesGroupingStrategy,
  FinancialTitleGroupingStrategy,
} from './financial-title-grouping.strategy';

export type InstallmentStatusDraft = 'PENDING' | 'OVERDUE' | 'PAID';

export interface InstallmentDraft {
  sourceRow: InadimplenteSourceRow;
  sequenceNumber: number;
  /**
   * true quando a origem grava parcela=0 (visto em ~38% da tabela, sempre
   * junto com parcelas_total=0): cobranças recorrentes/financiadas por
   * terceiro (Provi, PayPal recorrente, cheque negativado etc.) que a origem
   * simplesmente não numera — não é dado ausente/inválido. NÃO tratar como
   * "parcela única" (1/1): isso é uma suposição de negócio que ainda não foi
   * validada com o time financeiro. sequenceNumber permanece 0 neste caso.
   */
  isUnnumbered: boolean;
  dueDate: Date;
  amount: number;
  status: InstallmentStatusDraft;
}

export interface RowRejection {
  sourceRow: InadimplenteSourceRow;
  reason: string;
}

export interface CustomerIdentityDraft {
  /** Cliente já conhecido (ver InadimplenteSourceRow.customerId). */
  customerId?: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  profile: string | null;
}

export interface FinancialTitleDraft {
  description: string | null;
  costCenter: string | null;
  unit: string | null;
  paymentMethod: string | null;
  isWrittenOff: boolean;
}

export interface GroupedInadimplenteTitle {
  groupKey: string;
  customerIdentity: CustomerIdentityDraft;
  title: FinancialTitleDraft;
  installments: InstallmentDraft[];
}

/**
 * Chave de idempotência/rastreabilidade de uma linha na sincronização.
 *
 * Usa `id` (da própria tabela do BigQuery), NÃO `real_id`, apesar do nome
 * sugerir o contrário. Medido em 21/09/2026 comparando o ledger da carga de
 * 24/08 com a origem de 18/09:
 *
 *   real_id  → 43% das chaves ainda existiam na origem
 *   id       → 99% ainda existiam
 *
 * O `real_id` é regenerado a cada recarga do ETL a montante: a tabela é
 * recriada por inteiro e, quando linhas saem, as seguintes deslizam de valor.
 * Dos registros que "desapareceram" da origem, 98% reapareceram com OUTRO
 * real_id e os mesmos dados de negócio (mesmo cliente, descrição, parcela e
 * vencimento) — deslocamentos pequenos e negativos, assinatura de id
 * sequencial. Com ele como chave, cada sincronização via mais da metade da
 * carteira como nova e reinseria tudo; foi o que duplicou a carga.
 *
 * O 1% restante é rotatividade real da carteira (parcela quitada sai da
 * origem), que é o comportamento esperado.
 *
 * `real_id` fica como fallback defensivo para o caso de `id` vir vazio, e
 * segue no rawPayload do ledger para rastreabilidade.
 */
export function externalIdFor(row: InadimplenteSourceRow): string {
  if (row.id && String(row.id).trim().length > 0) return String(row.id);
  return row.realId ?? '';
}

/**
 * Converte uma linha de origem em um draft de Installment, ou rejeita a
 * linha com um motivo (sem lançar exceção — cada linha é independente).
 */
export type InstallmentDraftResult =
  | { ok: true; installment: InstallmentDraft }
  | { ok: false; rejection: RowRejection };

// Guarda de tipo explícita: com strictNullChecks desligado (config do projeto),
// o narrowing de union discriminada por `if/else` não funciona no branch
// negativo — usar `x is T` força o narrowing correto em ambos os branches.
export function isInstallmentDraft(
  result: InstallmentDraftResult,
): result is { ok: true; installment: InstallmentDraft } {
  return result.ok === true;
}

export function mapRowToInstallmentDraft(row: InadimplenteSourceRow): InstallmentDraftResult {
  if (!row.dueDate) {
    return { ok: false, rejection: { sourceRow: row, reason: 'data_vencimento ausente' } };
  }
  const dueDate = new Date(row.dueDate);
  if (Number.isNaN(dueDate.getTime())) {
    return { ok: false, rejection: { sourceRow: row, reason: 'data_vencimento inválida' } };
  }

  const sequenceNumber = Number.parseInt(row.installmentNumber ?? '', 10);
  if (!Number.isFinite(sequenceNumber) || sequenceNumber < 0) {
    return { ok: false, rejection: { sourceRow: row, reason: 'parcela ausente ou não numérica' } };
  }
  const isUnnumbered = sequenceNumber === 0;

  const amount =
    row.amountCents != null ? row.amountCents / 100 : row.amount != null ? row.amount : null;
  if (amount == null || !Number.isFinite(amount)) {
    return { ok: false, rejection: { sourceRow: row, reason: 'valor ausente' } };
  }

  // Parcela já paga na origem (histórico pago, ver inadimplente-source-row.ts)
  // entra como PAID para aparecer no histórico do aluno sem contar como dívida.
  const status: InstallmentStatusDraft = row.paid ? 'PAID' : (row.daysOverdue ?? 0) > 0 ? 'OVERDUE' : 'PENDING';

  return {
    ok: true,
    installment: { sourceRow: row, sequenceNumber, isUnnumbered, dueDate, amount, status },
  };
}

/** Linha mais recente do grupo (por _carregado_em) — canônica para dados cadastrais/do título. */
function mostRecentRow(rows: InadimplenteSourceRow[]): InadimplenteSourceRow {
  return rows.reduce((latest, current) => {
    const latestTime = latest.loadedAt ? new Date(latest.loadedAt).getTime() : -Infinity;
    const currentTime = current.loadedAt ? new Date(current.loadedAt).getTime() : -Infinity;
    return currentTime > latestTime ? current : latest;
  });
}

export interface GroupInadimplenteRowsResult {
  groups: GroupedInadimplenteTitle[];
  rejections: RowRejection[];
}

/**
 * Agrupa linhas cruas em títulos usando a FinancialTitleGroupingStrategy
 * injetada (padrão: CompositeAttributesGroupingStrategy) e monta os drafts de
 * Customer/FinancialTitle/Installment. Não persiste nada — função pura,
 * testável sem BigQuery/Prisma.
 */
export function groupInadimplenteRows(
  rows: InadimplenteSourceRow[],
  strategy: FinancialTitleGroupingStrategy = new CompositeAttributesGroupingStrategy(),
): GroupInadimplenteRowsResult {
  const byGroupKey = new Map<string, InadimplenteSourceRow[]>();
  for (const row of rows) {
    const key = strategy.groupKeyFor(row);
    const bucket = byGroupKey.get(key);
    if (bucket) bucket.push(row);
    else byGroupKey.set(key, [row]);
  }

  const groups: GroupedInadimplenteTitle[] = [];
  const rejections: RowRejection[] = [];

  for (const [groupKey, groupRows] of byGroupKey) {
    const canonical = mostRecentRow(groupRows);
    if (!canonical.customerName) {
      for (const row of groupRows) {
        rejections.push({ sourceRow: row, reason: 'cliente sem nome — grupo descartado' });
      }
      continue;
    }

    const installments: InstallmentDraft[] = [];
    for (const row of groupRows) {
      const result = mapRowToInstallmentDraft(row);
      if (isInstallmentDraft(result)) installments.push(result.installment);
      else rejections.push(result.rejection);
    }
    if (installments.length === 0) continue;

    groups.push({
      groupKey,
      customerIdentity: {
        customerId: groupRows.find((row) => row.customerId)?.customerId ?? null,
        name: canonical.customerName,
        email: canonical.email,
        phone: canonical.phone,
        profile: canonical.profile,
      },
      title: {
        description: canonical.description,
        costCenter: canonical.costCenter,
        unit: canonical.unit,
        paymentMethod: canonical.paymentMethod,
        isWrittenOff: groupRows.some((row) => row.isWrittenOff === 1),
      },
      installments,
    });
  }

  return { groups, rejections };
}
