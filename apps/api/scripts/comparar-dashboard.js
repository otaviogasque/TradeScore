/**
 * Compara a agregacao do dashboard feita no BANCO com o calculo original em
 * JavaScript, cliente a cliente, sobre a base inteira.
 *
 * Existem duas implementacoes da mesma regra de multa e juros:
 *
 *   customer-summary.ts       deriveCustomerSummary (JS, a original)
 *   customer-stats.sql.ts     montarConsultaStats   (SQL, a rapida)
 *
 * Duas implementacoes da mesma conta de dinheiro divergem em silencio se nada
 * as confrontar. Este script e o confronto: rode depois de qualquer mudanca em
 * juros, multa, status de parcela/titulo ou no escopo do operador.
 *
 *   node ./scripts/comparar-dashboard.js
 *
 * So le. Nao grava nada.
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { deriveCustomerSummary } = require('../dist/src/modules/customers/domain/customer-summary');
const { resolveLateFeeConfig } = require('../dist/src/modules/customers/domain/late-fee-config');
const { toSettingsMap } = require('../dist/src/modules/settings/domain/settings.entity');
const { montarConsultaStats } = require('../dist/src/modules/customers/infra/customer-stats.sql');

const p = new PrismaClient();

// Um centavo. Abaixo disso a diferenca e ruido de ponto flutuante — o JS soma
// em double e o Postgres soma na ordem dele, entao o ultimo digito pode variar.
const TOLERANCIA = 0.01;

const ms = () => Number(process.hrtime.bigint() / 1000000n);

/** Mesmo buildWhere do repositorio, para o caminho em JS. */
function whereEscopo(createdById) {
  const AND = [{ deletedAt: null }];
  if (createdById) {
    AND.push({
      OR: [
        { createdById },
        { negotiations: { some: { createdById, deletedAt: null } } },
        { negotiations: { none: { deletedAt: null, status: { notIn: ['CANCELLED', 'COMPLETED'] } } } },
      ],
    });
  }
  return { AND };
}

async function comparar(rotulo, createdById) {
  const settings = await p.setting.findMany();
  const config = resolveLateFeeConfig(toSettingsMap(settings));

  // MESMO instante nas duas: os juros dependem de "hoje", e alguns segundos de
  // diferenca entre uma execucao e outra ja mudariam os centavos.
  const hoje = new Date();

  console.log('');
  console.log('='.repeat(94));
  console.log(rotulo);
  console.log('='.repeat(94));
  console.log('config:', JSON.stringify(config));

  let t = ms();
  const brutos = await p.customer.findMany({
    where: whereEscopo(createdById),
    select: {
      id: true,
      financialTitles: {
        where: { deletedAt: null },
        select: {
          status: true,
          isWrittenOff: true,
          // Sem isto o JS trata dívida de plataforma (Provi/TMB/Hotmart) como
          // da TradeStars e diverge do SQL, que a exclui pela forma de pagamento.
          paymentMethod: true,
          installments: { where: { deletedAt: null }, select: { status: true, amount: true, dueDate: true } },
        },
      },
    },
  });
  const tempoJs = ms() - t;
  const bytes = Buffer.byteLength(JSON.stringify(brutos));

  const antigos = new Map();
  for (const c of brutos) {
    const s = deriveCustomerSummary(c.financialTitles, config, hoje);
    antigos.set(c.id, s);
  }

  t = ms();
  const novos = await p.$queryRaw(montarConsultaStats(config, hoje, createdById));
  const tempoSql = ms() - t;

  console.log('');
  console.log('  JS  :', String(tempoJs).padStart(6), 'ms |', brutos.length, 'clientes |', (bytes / 1048576).toFixed(1), 'MB');
  console.log('  SQL :', String(tempoSql).padStart(6), 'ms |', novos.length, 'clientes |',
    (Buffer.byteLength(JSON.stringify(novos)) / 1048576).toFixed(2), 'MB');
  if (tempoSql > 0) console.log('  ganho:', (tempoJs / tempoSql).toFixed(1) + 'x mais rapido');

  // ── conjunto de clientes ────────────────────────────────────────────────
  const idsJs = new Set(antigos.keys());
  const idsSql = new Set(novos.map((n) => n.id));
  const soNoJs = [...idsJs].filter((i) => !idsSql.has(i));
  const soNoSql = [...idsSql].filter((i) => !idsJs.has(i));

  console.log('');
  console.log('  clientes so no JS :', soNoJs.length, soNoJs.slice(0, 3).join(' '));
  console.log('  clientes so no SQL:', soNoSql.length, soNoSql.slice(0, 3).join(' '));

  // ── campo a campo ───────────────────────────────────────────────────────
  const divergencias = { openAmount: [], status: [], oldestOverdue: [] };
  let somaJs = 0;
  let somaSql = 0;
  let maiorDif = 0;

  for (const n of novos) {
    const a = antigos.get(n.id);
    if (!a) continue;

    somaJs += a.openAmount;
    somaSql += Number(n.openAmount);

    const dif = Math.abs(a.openAmount - Number(n.openAmount));
    if (dif > maiorDif) maiorDif = dif;
    if (dif > TOLERANCIA) {
      divergencias.openAmount.push({ id: n.id, js: a.openAmount, sql: Number(n.openAmount), dif });
    }

    const statusSql = n.temNegociacao ? 'em_negociacao' : n.temAtivo ? (n.temVencido ? 'ativo' : 'em_dia') : n.temTitulo ? 'quitado' : 'inativo';
    if (statusSql !== a.status) divergencias.status.push({ id: n.id, js: a.status, sql: statusSql });

    const jsData = a.oldestOverdueDueDate ? new Date(a.oldestOverdueDueDate).getTime() : null;
    const sqlData = n.oldestOverdueDueDate ? new Date(n.oldestOverdueDueDate).getTime() : null;
    if (jsData !== sqlData) {
      divergencias.oldestOverdue.push({
        id: n.id,
        js: a.oldestOverdueDueDate && new Date(a.oldestOverdueDueDate).toISOString(),
        sql: n.oldestOverdueDueDate && new Date(n.oldestOverdueDueDate).toISOString(),
      });
    }
  }

  console.log('');
  console.log('  soma openAmount JS :', somaJs.toFixed(2));
  console.log('  soma openAmount SQL:', somaSql.toFixed(2));
  console.log('  diferenca total    :', Math.abs(somaJs - somaSql).toFixed(4));
  console.log('  maior diferenca num cliente:', maiorDif.toFixed(6));
  console.log('');
  console.log('  divergencias openAmount   :', divergencias.openAmount.length);
  console.log('  divergencias status       :', divergencias.status.length);
  console.log('  divergencias oldestOverdue:', divergencias.oldestOverdue.length);

  for (const chave of Object.keys(divergencias)) {
    for (const d of divergencias[chave].slice(0, 5)) {
      console.log('     ', chave, JSON.stringify(d));
    }
  }

  const ok =
    soNoJs.length === 0 &&
    soNoSql.length === 0 &&
    divergencias.openAmount.length === 0 &&
    divergencias.status.length === 0 &&
    divergencias.oldestOverdue.length === 0;

  console.log('');
  console.log(' ', ok ? 'IDENTICOS — as duas implementacoes concordam' : 'DIVERGEM — nao trocar ate entender');
  return ok;
}

(async () => {
  const todosOk = [];
  todosOk.push(await comparar('ESCOPO GLOBAL (admin, gestor, dev)', undefined));

  // Um operador de verdade, para conferir as tres condicoes do escopo.
  const op = await p.user.findFirst({ where: { role: 'OPERATOR', deletedAt: null }, select: { id: true, email: true } });
  if (op) todosOk.push(await comparar(`ESCOPO DE OPERADOR (${op.email})`, op.id));

  console.log('');
  console.log(todosOk.every(Boolean) ? 'RESULTADO: pode trocar.' : 'RESULTADO: NAO trocar.');
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 6).join(' | ')))
  .finally(() => p.$disconnect());
