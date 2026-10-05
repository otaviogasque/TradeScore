import { InadimplenteSourceRow } from './inadimplente-source-row';
import { customerIdentityKeyFor } from './financial-title-grouping.strategy';

/**
 * Parcelas futuras (ainda não vencidas) das dívidas que já estão em atraso.
 *
 * A tabela `inadimplentes` do BigQuery só tem parcela vencida (dias_atraso >= 1,
 * medido em 05/10/2026: nenhuma linha com vencimento futuro), então o histórico
 * do aluno mostrava só o que já atrasou. O cronograma completo está em
 * `parcelas_recebimento` — mas ela NÃO tem e-mail nem telefone, que são a
 * identidade do aluno no agrupamento (customerIdentityKeyFor).
 *
 * Daqui a solução: cada parcela futura é casada com uma dívida já presente em
 * `inadimplentes` pelos atributos da dívida (nome, descrição, centro de custo,
 * unidade, total de parcelas) e HERDA a identidade dela. Com a mesma identidade,
 * cai no mesmo grupo do agrupamento normal — mesmo título, sem regra paralela.
 *
 * Sem dívida vencida correspondente, a parcela fica de fora: aluno em dia não é
 * inadimplente. Se os atributos casarem com mais de um aluno (homônimos com a
 * mesma dívida), também fica de fora — melhor faltar no histórico do que entrar
 * na dívida de outra pessoa.
 */

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function normalizeNumeric(value: string | null | undefined): string {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? String(parsed) : normalize(value);
}

/** O que identifica a dívida nas duas tabelas (sem e-mail/telefone). */
export function debtAttributesKeyFor(row: InadimplenteSourceRow): string {
  return [
    normalize(row.customerName),
    normalize(row.description),
    normalize(row.costCenter),
    normalize(row.unit),
    normalizeNumeric(row.totalInstallments),
  ].join('|');
}

export interface AttachUpcomingResult {
  /** Parcelas futuras prontas para entrar no agrupamento, já com a identidade do aluno. */
  attached: InadimplenteSourceRow[];
  /** Sem dívida vencida com os mesmos atributos. */
  unmatched: number;
  /** Atributos casam com mais de um aluno — ficaram de fora. */
  ambiguous: number;
}

export function attachUpcomingInstallments(
  overdueRows: InadimplenteSourceRow[],
  upcomingRows: InadimplenteSourceRow[],
): AttachUpcomingResult {
  const porAtributos = new Map<string, { identidades: Set<string>; modelo: InadimplenteSourceRow }>();
  const idsVencidos = new Set<string>();
  for (const row of overdueRows) {
    if (row.id) idsVencidos.add(String(row.id));
    const chave = debtAttributesKeyFor(row);
    const entrada = porAtributos.get(chave);
    if (entrada) entrada.identidades.add(customerIdentityKeyFor(row));
    else porAtributos.set(chave, { identidades: new Set([customerIdentityKeyFor(row)]), modelo: row });
  }

  const attached: InadimplenteSourceRow[] = [];
  let unmatched = 0;
  let ambiguous = 0;
  for (const row of upcomingRows) {
    // Já está como vencida nesta carga: a linha de `inadimplentes` manda.
    if (row.id && idsVencidos.has(String(row.id))) continue;

    const entrada = porAtributos.get(debtAttributesKeyFor(row));
    if (!entrada) {
      unmatched++;
      continue;
    }
    if (entrada.identidades.size > 1) {
      ambiguous++;
      continue;
    }

    const { modelo } = entrada;
    attached.push({
      ...row,
      customerName: modelo.customerName,
      email: modelo.email,
      phone: modelo.phone,
      profile: modelo.profile,
      // Não vencida: o mapper gera PENDING. Distrato vem da linha vencida.
      daysOverdue: 0,
      isWrittenOff: null,
      // Sem data de carga, nunca vira a linha canônica do grupo (mostRecentRow):
      // os dados da dívida continuam vindo de `inadimplentes`.
      loadedAt: null,
    });
  }

  return { attached, unmatched, ambiguous };
}
