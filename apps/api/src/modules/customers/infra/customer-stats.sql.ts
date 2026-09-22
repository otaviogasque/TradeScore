import { Prisma } from '@prisma/client';
import { LateFeeConfig } from '../domain/late-fee-config';

/**
 * Agregação do resumo financeiro por cliente, feita no banco.
 *
 * Existe porque o dashboard trazia TODAS as parcelas para somar em JavaScript:
 * medido em 22/09/2026, 9.696 clientes / 90.374 parcelas / 7,6 MB / 5.588 ms
 * para produzir 6 números e um gráfico de 6 meses. Aqui volta uma linha por
 * cliente — os mesmos campos que `deriveCustomerSummary` produz e que o
 * dashboard consome.
 *
 * O cálculo de multa e juros é o MESMO de `customer-summary.ts`, reescrito em
 * SQL. Duas implementações da mesma regra de dinheiro é uma dívida real: quem
 * mexer numa tem que mexer na outra. O que segura isso é
 * `scripts/comparar-dashboard.js`, que roda as duas sobre a base inteira e
 * compara cliente a cliente — rode-o depois de qualquer mudança em juros/multa.
 *
 * Por que dá para escrever em SQL sem aproximação: multa e juros são LINEARES
 * no valor da parcela, e os dias de atraso saem de `dueDate`. Nada depende de
 * estado acumulado entre parcelas.
 */

/**
 * Schema em que as tabelas vivem, qualificado explicitamente em toda a consulta.
 *
 * Sem isso o SQL cru resolve pelo `search_path` — e o pooler do Supabase
 * trabalha em modo transação, então o `search_path` definido por OUTRA conexão
 * sobrevive e vaza. Medido em 22/09/2026: esta consulta, rodando contra
 * produção, devolveu os 8 clientes do schema de teste porque a API de QA tinha
 * passado pelo mesmo pooler. As consultas do Prisma escapam porque ele já
 * qualifica o schema; o SQL cru não escapa sozinho.
 *
 * O nome sai do `?schema=` da própria connection string que o Prisma usa, então
 * acompanha produção (sem parâmetro, `public`) e a API de QA (`qa_teste`) sem
 * configuração extra.
 */
function schemaDoPrisma(): string {
  const url = process.env.DATABASE_URL_SANDBOX ?? process.env.DATABASE_URL ?? '';
  let nome = 'public';
  try {
    nome = new URL(url).searchParams.get('schema') || 'public';
  } catch {
    // Connection string ausente ou malformada: `public` é o padrão do Postgres
    // e o mesmo que o Prisma assumiria.
  }
  // O valor vem de env, mas vira identificador na consulta e não dá para
  // parametrizar — recusa qualquer coisa fora de um nome simples.
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(nome)) {
    throw new Error(`Nome de schema inválido na connection string: ${nome}`);
  }
  return nome;
}

export interface CustomerStatsRow {
  id: string;
  temNegociacao: boolean;
  temAtivo: boolean;
  temTitulo: boolean;
  openAmount: number;
  oldestOverdueDueDate: Date | null;
}

/**
 * Expressão SQL dos juros sobre `valor`, dados `dias` de atraso.
 *
 * Espelha `calculateTieredInterest`: cada faixa cobra a própria taxa só sobre
 * os dias que caem dentro dela, sem compor. Com as faixas ordenadas por
 * `maxDays`, os dias da faixa i são
 *
 *     min(teto_i, dias) - min(teto_{i-1}, dias)
 *
 * que é sempre >= 0 e dispensa o `continue` do laço em JS. `maxDays: null` é a
 * última faixa e vira um teto infinito — aqui, `dias`.
 *
 * Sem faixas configuradas, cai na taxa única mensal, igual ao JS.
 */
function expressaoJuros(config: LateFeeConfig): string {
  const tiers = config.interestTiers ?? [];

  if (tiers.length === 0) {
    const taxaDiaria = config.monthlyInterestRate / 100 / 30;
    return `(valor * ${taxaDiaria} * dias)`;
  }

  const partes: string[] = [];
  let tetoAnterior: number | null = 0;
  for (const tier of tiers) {
    // `maxDays: null` = sem teto: os dias da faixa vão até `dias`.
    const teto = tier.maxDays === null ? 'dias' : `LEAST(${tier.maxDays}, dias)`;
    const anterior = tetoAnterior === null ? 'dias' : `LEAST(${tetoAnterior}, dias)`;
    const taxaDiaria = tier.monthlyRate / 100 / 30;
    partes.push(`(valor * ${taxaDiaria} * GREATEST(0, ${teto} - ${anterior}))`);
    tetoAnterior = tier.maxDays;
  }
  return `(${partes.join(' + ')})`;
}

/**
 * Valida que a configuração só traz números finitos antes de virar texto de
 * SQL. As faixas vêm de `settings`, que ADMIN/DEV editam pela tela — sem esta
 * checagem, um valor estranho gravado ali entraria na consulta como texto.
 * Números não são parametrizáveis aqui porque compõem a expressão, não valores.
 */
function validarConfig(config: LateFeeConfig): void {
  const numeros = [
    config.penaltyPercent,
    config.monthlyInterestRate,
    ...(config.interestTiers ?? []).flatMap((t) => [t.monthlyRate, t.maxDays ?? 0]),
  ];
  for (const n of numeros) {
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
      throw new Error(`Configuração de multa/juros inválida para o cálculo: ${JSON.stringify(config)}`);
    }
  }
}

/**
 * `createdById` preenchido (OPERATOR) reproduz as três condições do
 * `buildWhere` do repositório: cadastrou, já negocia, ou o cliente está livre.
 * Qualquer divergência aqui muda o que o operador vê no dashboard, então o
 * comparador confere os dois escopos.
 */
function condicaoEscopo(schema: string, createdById?: string): Prisma.Sql {
  if (!createdById) return Prisma.sql``;
  const negotiations = Prisma.raw(`"${schema}".negotiations`);
  return Prisma.sql`
    AND (
      c."createdById" = ${createdById}
      OR EXISTS (
        SELECT 1 FROM ${negotiations} n
         WHERE n."customerId" = c.id AND n."createdById" = ${createdById} AND n."deletedAt" IS NULL
      )
      OR NOT EXISTS (
        SELECT 1 FROM ${negotiations} n
         WHERE n."customerId" = c.id AND n."deletedAt" IS NULL
           AND n.status NOT IN ('CANCELLED', 'COMPLETED')
      )
    )`;
}

export function montarConsultaStats(
  config: LateFeeConfig,
  today: Date,
  createdById?: string,
): Prisma.Sql {
  validarConfig(config);

  const schema = schemaDoPrisma();
  const customers = Prisma.raw(`"${schema}".customers`);
  const financialTitles = Prisma.raw(`"${schema}".financial_titles`);
  const installments = Prisma.raw(`"${schema}".installments`);
  const escopo = condicaoEscopo(schema, createdById);

  const juros = expressaoJuros(config);
  const multa = `valor * ${config.penaltyPercent / 100}`;

  // `dias` replica `Math.floor((today - dueDate) / MS_PER_DAY)` do JS: diferença
  // de instantes em segundos, não de datas de calendário. `today` vai como
  // parâmetro para que o comparador possa fixar o mesmo instante nas duas
  // implementações — senão a diferença entre elas seria só o relógio andando.
  return Prisma.sql`
    WITH parcelas AS (
      SELECT
        c.id AS customer_id,
        i.status AS status,
        i."dueDate" AS due_date,
        i.amount::double precision AS valor,
        FLOOR(EXTRACT(EPOCH FROM (${today}::timestamp - i."dueDate")) / 86400) AS dias
        FROM ${customers} c
        JOIN ${financialTitles} t ON t."customerId" = c.id AND t."deletedAt" IS NULL
        JOIN ${installments} i ON i."financialTitleId" = t.id AND i."deletedAt" IS NULL
       WHERE c."deletedAt" IS NULL
         AND t."isWrittenOff" = false
         AND i.status IN ('PENDING', 'OVERDUE')
         ${escopo}
    ),
    somas AS (
      SELECT
        customer_id,
        SUM(
          valor + CASE
            WHEN status = 'OVERDUE' AND dias > 0 THEN ${Prisma.raw(multa)} + ${Prisma.raw(juros)}
            ELSE 0
          END
        ) AS open_amount,
        MIN(CASE WHEN status = 'OVERDUE' THEN due_date END) AS oldest_overdue
        FROM parcelas
       GROUP BY customer_id
    ),
    titulos AS (
      SELECT
        c.id AS customer_id,
        BOOL_OR(t.status = 'IN_NEGOTIATION') AS tem_negociacao,
        BOOL_OR(t.status IN ('OPEN', 'PARTIALLY_PAID')) AS tem_ativo,
        COUNT(t.id) > 0 AS tem_titulo
        FROM ${customers} c
        JOIN ${financialTitles} t ON t."customerId" = c.id AND t."deletedAt" IS NULL
       WHERE c."deletedAt" IS NULL
         ${escopo}
       GROUP BY c.id
    )
    SELECT
      c.id AS id,
      COALESCE(ti.tem_negociacao, false) AS "temNegociacao",
      COALESCE(ti.tem_ativo, false) AS "temAtivo",
      COALESCE(ti.tem_titulo, false) AS "temTitulo",
      COALESCE(s.open_amount, 0)::double precision AS "openAmount",
      s.oldest_overdue AS "oldestOverdueDueDate"
      FROM ${customers} c
      LEFT JOIN somas s ON s.customer_id = c.id
      LEFT JOIN titulos ti ON ti.customer_id = c.id
     WHERE c."deletedAt" IS NULL
       ${escopo}
  `;
}
