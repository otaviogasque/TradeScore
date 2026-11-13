import { Prisma } from '@prisma/client';
import { PLATFORM_SQL_REGEX } from '../../financial-titles/domain/collection-platform';
import { LateFeeConfig } from '../domain/late-fee-config';
import { tabela } from '../../../infra/prisma/schema-qualificado';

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

export interface CustomerStatsRow {
  id: string;
  temNegociacao: boolean;
  temAtivo: boolean;
  /** Título aberto com parcela vencida — separa 'ativo' (inadimplente) de 'em_dia'. */
  temVencido: boolean;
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
function condicaoEscopo(createdById?: string): Prisma.Sql {
  if (!createdById) return Prisma.sql``;
  const negotiations = tabela('negotiations');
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

  const customers = tabela('customers');
  const financialTitles = tabela('financial_titles');
  const installments = tabela('installments');
  const escopo = condicaoEscopo(createdById);
  // Dívida de plataforma (Provi, TMB, Hotmart) não é carteira da cobrança — fica
  // fora do valor e do status, como em deriveCustomerSummary. A mesma regra nos
  // dois lados: ver financial-titles/domain/collection-platform.ts.
  const foraDePlataforma = Prisma.sql`AND NOT (coalesce(t."paymentMethod", '') ~* ${PLATFORM_SQL_REGEX})`;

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
         -- Só o que já venceu: PENDING com vencimento futuro é "a vencer", não
         -- inadimplência (mesmo corte de openAmountOf em customer-summary.ts).
         AND (i.status = 'OVERDUE' OR (i.status = 'PENDING' AND i."dueDate" < ${today}::timestamp))
         ${foraDePlataforma}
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
        -- Mesmo corte de hasOverdueInstallment (customer-summary.ts): OVERDUE,
        -- ou PENDING que já venceu. Inclui distrato, como no JS.
        BOOL_OR(
          t.status IN ('OPEN', 'PARTIALLY_PAID') AND EXISTS (
            SELECT 1 FROM ${installments} iv
             WHERE iv."financialTitleId" = t.id AND iv."deletedAt" IS NULL
               AND (iv.status = 'OVERDUE' OR (iv.status = 'PENDING' AND iv."dueDate" < ${today}::timestamp))
          )
        ) AS tem_vencido,
        COUNT(t.id) > 0 AS tem_titulo
        FROM ${customers} c
        JOIN ${financialTitles} t ON t."customerId" = c.id AND t."deletedAt" IS NULL
       WHERE c."deletedAt" IS NULL
         ${foraDePlataforma}
         ${escopo}
       GROUP BY c.id
    )
    SELECT
      c.id AS id,
      COALESCE(ti.tem_negociacao, false) AS "temNegociacao",
      COALESCE(ti.tem_ativo, false) AS "temAtivo",
      COALESCE(ti.tem_vencido, false) AS "temVencido",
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
