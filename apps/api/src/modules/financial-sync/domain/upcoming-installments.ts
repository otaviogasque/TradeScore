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
 * `inadimplentes` pelos atributos da dívida (descrição, centro de custo,
 * unidade, total de parcelas — ver debtAttributesKeyFor sobre o nome) e HERDA a
 * identidade dela. Com a mesma identidade,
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

/**
 * O que identifica a dívida nas duas tabelas (sem e-mail/telefone).
 *
 * SEM o `cliente`, de propósito. As duas tabelas gravam o nome de jeitos
 * diferentes: depois de uma renegociação, `parcelas_recebimento.cliente` vem
 * anotado ("<aluno> - renegociação", "- acordo juridico"...) e
 * `inadimplentes.cliente` vem com o nome puro — às vezes também com um
 * complemento entre parênteses que o cronograma não tem, ou um acento a menos.
 * A `descricao` é igual nas duas (é ela que carrega a anotação dos dois lados).
 *
 * Medido em 09/11/2026 sobre a carga real: com o `cliente` na chave, 4.786 das
 * 14.084 parcelas futuras (34%) ficavam de fora — quase todas de alunos que já
 * tinham renegociado, que então apareciam só com as vencidas e não dava para
 * lançar a renegociação do plano inteiro. Sem ele, todas as 14.084 encaixam,
 * nenhuma que encaixava antes se perde e nenhuma fica ambígua; nas 42 em que o
 * nome não começa igual, a conferência mascarada mostrou que é a mesma pessoa
 * (parênteses a mais ou uma letra de diferença).
 *
 * O nome não sai da conferência, só da CHAVE: attachUpcomingInstallments ainda
 * exige que os nomes sejam compatíveis (sameStudentName) — se a descrição um dia
 * vier genérica ("Curso X"), a parcela de um aluno em dia não cai na dívida de
 * outro. E chave que casa com mais de um aluno continua não encaixando.
 */
export function debtAttributesKeyFor(row: InadimplenteSourceRow): string {
  return [
    normalize(row.description),
    normalize(row.costCenter),
    normalize(row.unit),
    normalizeNumeric(row.totalInstallments),
  ].join('|');
}

/**
 * O nome da pessoa, sem o que o financeiro acrescenta: acento, caixa, o que vem
 * entre parênteses e a anotação depois de " - " ("- renegociação", "-acordo").
 */
export function personNameKey(name: string | null | undefined): string {
  return (name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+-.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistance(a: string, b: string): number {
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    anterior = atual;
  }
  return anterior[b.length];
}

/**
 * Mesma pessoa, com a grafia que cada tabela usa? Iguais depois de personNameKey,
 * ou até 2 letras de diferença (acento trocado, erro de digitação) — só em nome
 * completo (15+ caracteres): em nome curto, uma letra já é outra pessoa ("Ana
 * Lima" x "Ana Lira"). Medido em 09/11/2026: as divergências reais eram
 * parênteses a mais e 1 letra, sempre em nome completo.
 */
const MIN_NAME_LENGTH_FOR_TYPO = 15;

export function sameStudentName(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = personNameKey(a);
  const kb = personNameKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  return Math.min(ka.length, kb.length) >= MIN_NAME_LENGTH_FOR_TYPO && editDistance(ka, kb) <= 2;
}

export interface AttachUpcomingResult {
  /** Parcelas futuras prontas para entrar no agrupamento, já com a identidade do aluno. */
  attached: InadimplenteSourceRow[];
  /** Sem dívida vencida com os mesmos atributos. */
  unmatched: number;
  /** Atributos casam com mais de um aluno — ficaram de fora. */
  ambiguous: number;
  /** Atributos casam, mas o nome é de outra pessoa — ficaram de fora. */
  nameMismatch: number;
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
  let nameMismatch = 0;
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
    // Melhor faltar no histórico do que entrar na dívida de outra pessoa.
    if (!sameStudentName(modelo.customerName, row.customerName)) {
      nameMismatch++;
      continue;
    }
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

  return { attached, unmatched, ambiguous, nameMismatch };
}
