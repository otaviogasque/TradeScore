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

/**
 * Nome para gravar no cadastro de um aluno que só existe em
 * `parcelas_recebimento`: o nome da linha sem a anotação do financeiro e sem o
 * que vem entre parênteses, preservando maiúsculas e acentos.
 */
export function studentDisplayName(name: string | null | undefined): string {
  return (name ?? '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+-.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Aluno já conhecido: cliente do banco ou identidade de uma linha de `inadimplentes`. */
export interface KnownStudent {
  customerId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  profile?: string | null;
}

export interface AttachByNameResult {
  /** Parcelas prontas para o agrupamento, com a identidade do aluno. */
  attached: InadimplenteSourceRow[];
  /** Casaram com um único aluno já conhecido. */
  matchedExisting: number;
  /** Aluno novo: nome sem correspondência, entra só pelo nome. */
  newStudents: number;
  /** O nome casa com mais de um aluno conhecido: ficaram de fora. */
  ambiguous: number;
}

function knownStudentKey(student: KnownStudent): string {
  if (student.email?.trim()) return `email:${student.email.trim().toLowerCase()}`;
  if (student.phone?.trim()) return `phone:${student.phone.replace(/\D/g, '')}`;
  if (student.customerId) return `id:${student.customerId}`;
  return `name:${personNameKey(student.name)}`;
}

/**
 * O que liga duas entradas ao mesmo aluno: a chave de contato de sempre
 * (knownStudentKey) e, quando há, o cadastro (`customerId`).
 *
 * O cadastro entrou em 14/12/2026. A linha de `inadimplentes` sem e-mail nem
 * telefone tinha chave `name:` e o cadastro que o sync criou A PARTIR DELA,
 * também sem contato, tinha chave `id:` — o mesmo aluno contava como dois, e
 * as parcelas a vencer dele ficavam de fora como "homônimos". Medido: 233
 * parcelas a vencer (28 nomes), 77 delas de R$ 598,00. Com o `customerId` que a
 * linha vencida recebeu no ledger (ver carregarAlunosAtivos), as duas se juntam.
 */
function knownStudentLinks(student: KnownStudent): string[] {
  const chave = knownStudentKey(student);
  return student.customerId && !chave.startsWith('id:') ? [chave, `id:${student.customerId}`] : [chave];
}

/** Junta as entradas que compartilham chave ou cadastro; cada grupo é um aluno. */
function mergeKnownStudents(students: KnownStudent[]): KnownStudent[] {
  let grupos: Array<{ links: Set<string>; aluno: KnownStudent }> = [];
  for (const student of students) {
    const novo = { links: new Set(knownStudentLinks(student)), aluno: student };
    const separados: typeof grupos = [];
    for (const g of grupos) {
      if (![...novo.links].some((l) => g.links.has(l))) {
        separados.push(g);
        continue;
      }
      g.links.forEach((l) => novo.links.add(l));
      // Mesmo aluno visto no banco e em `inadimplentes`: fica a versão com id.
      if (g.aluno.customerId || !novo.aluno.customerId) novo.aluno = g.aluno;
    }
    grupos = [...separados, novo];
  }
  return grupos.map((g) => g.aluno);
}

/**
 * Parcelas a vencer de alunos que NÃO estão em `inadimplentes` (alunos em dia),
 * ou de outra dívida de um aluno que está lá — as que attachUpcomingInstallments
 * não encaixou por atributos da dívida.
 *
 * `parcelas_recebimento` não tem e-mail nem telefone, então aqui a única ponte
 * é o NOME (personNameKey, que já ignora acento, caixa, parênteses e a anotação
 * " - renegociação"). Decisão de 13/11/2026: carregar só alunos ATIVOS (com
 * parcela a vencer), não os ex-alunos quitados.
 *
 *  - nome de um único aluno conhecido: herda a identidade dele (e o
 *    `customerId`, para cair no MESMO cadastro mesmo quando ele não tem e-mail
 *    nem telefone);
 *  - nome de mais de um aluno conhecido (homônimos): fica de fora — melhor
 *    faltar do que entrar na conta de outra pessoa;
 *  - nome sem correspondência: aluno novo, entra só com o nome
 *    (studentDisplayName). Nas cargas seguintes ele já é um cliente do banco e
 *    cai no primeiro caso.
 *
 * Limite conhecido: dois alunos NOVOS com o mesmo nome viram um cadastro só —
 * sem e-mail na origem não há como separá-los.
 */
export function attachByStudentName(
  rows: InadimplenteSourceRow[],
  known: KnownStudent[],
): AttachByNameResult {
  const entradasPorNome = new Map<string, KnownStudent[]>();
  for (const student of known) {
    const nome = personNameKey(student.name);
    if (!nome) continue;
    entradasPorNome.set(nome, [...(entradasPorNome.get(nome) ?? []), student]);
  }
  const porNome = new Map<string, KnownStudent[]>();
  for (const [nome, entradas] of entradasPorNome) porNome.set(nome, mergeKnownStudents(entradas));

  const attached: InadimplenteSourceRow[] = [];
  let matchedExisting = 0;
  let newStudents = 0;
  let ambiguous = 0;
  for (const row of rows) {
    const nome = personNameKey(row.customerName);
    if (!nome) continue;
    const candidatos = [...(porNome.get(nome)?.values() ?? [])];
    if (candidatos.length > 1) {
      ambiguous++;
      continue;
    }
    const base = { ...row, daysOverdue: 0, isWrittenOff: null, loadedAt: null };
    if (candidatos.length === 1) {
      const [aluno] = candidatos;
      matchedExisting++;
      attached.push({
        ...base,
        customerId: aluno.customerId,
        customerName: aluno.name,
        email: aluno.email,
        phone: aluno.phone,
        profile: aluno.profile ?? row.profile,
      });
      continue;
    }
    newStudents++;
    attached.push({ ...base, customerId: null, customerName: studentDisplayName(row.customerName), email: null, phone: null });
  }
  return { attached, matchedExisting, newStudents, ambiguous };
}
