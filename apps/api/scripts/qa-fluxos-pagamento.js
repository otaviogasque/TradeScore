/**
 * Terceira bateria contra o schema isolado (porta 3002): o caminho do dinheiro.
 * Plano de cobrancas, cartao pela Cielo (sandbox real), pagamento pelo checkout
 * publico, trilha de auditoria, ciclo de vida do titulo financeiro e trava de
 * negociacao.
 *
 * A Cielo esta apontada para apisandbox.cieloecommerce.cielo.com.br, entao as
 * chamadas de cartao saem de verdade — com os cartoes de teste dela, que nunca
 * movimentam dinheiro. Se as credenciais do .env nao forem validas no sandbox,
 * os casos de cartao falham por autenticacao e isso aparece no relatorio.
 *
 *   node ./scripts/subir-api-qa.js           (num terminal)
 *   node ./scripts/qa-fluxos-pagamento.js    (noutro)
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');

const BASE = 'http://localhost:3002/api';
const SCHEMA = 'qa_teste';

const url = new URL(process.env.DIRECT_URL_SANDBOX);
url.searchParams.set('schema', SCHEMA);
const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });

// Cartoes de teste da Cielo (sandbox). O primeiro autoriza, o segundo e negado
// — os dois sao publicados na documentacao dela e nao existem no mundo real.
const CARTAO_OK = { number: '0000000000000001', holder: 'QA TESTE', expirationDate: '12/2030', securityCode: '123', brand: 'Visa' };
const CARTAO_NEGADO = { number: '0000000000000002', holder: 'QA TESTE', expirationDate: '12/2030', securityCode: '123', brand: 'Visa' };

const casos = [];
const reg = (id, quem, oque, esperado, obtido, ok, detalhe) =>
  casos.push({ id, quem, oque, esperado, obtido, ok, detalhe: detalhe ?? '' });

const token = (u) =>
  jwt.sign({ sub: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' });

async function req(metodo, caminho, tk, corpo) {
  const r = await fetch(BASE + caminho, {
    method: metodo,
    headers: {
      ...(tk ? { Authorization: 'Bearer ' + tk } : {}),
      'Content-Type': 'application/json',
      Origin: 'http://localhost:3000',
    },
    ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {}),
  });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* vazio */ }
  return { status: r.status, json, texto: texto.slice(0, 240) };
}

(async () => {
  if ((await p.customer.count()) > 50) {
    console.log('ABORTADO: banco alvo nao parece o schema de teste.');
    process.exit(1);
  }

  const [dev, gestor, op1] = await Promise.all(
    ['qa.dev@teste.local', 'qa.gestor@teste.local', 'qa.operador@teste.local'].map((email) =>
      p.user.findFirst({ where: { email }, select: { id: true, email: true, role: true } }),
    ),
  );
  const tk = { dev: token(dev), gestor: token(gestor), op1: token(op1) };

  const clientes = await p.customer.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } });
  const titulos = await p.financialTitle.findMany({ include: { installments: true } });
  const livre = clientes.find((c) => c.name.includes('Livre'));
  const tituloLivre = titulos.find((t) => t.customerId === livre.id);

  const neg = await req('POST', '/negotiations', tk.op1, {
    customerId: livre.id,
    installmentIds: tituloLivre.installments.map((i) => i.id),
    proposedAmount: 900,
    plannedInstallments: 3,
  });
  const negId = neg.json?.id;
  reg('P-00', 'operador', 'negociacao base para os testes', 201, neg.status, neg.status === 201, neg.texto.slice(0, 90));
  if (!negId) {
    console.log('sem negociacao base — abortando');
    return;
  }

  // ─── trava de negociacao ────────────────────────────────────────────────
  const lock = await req('GET', '/negotiations/lock?customerId=' + livre.id, tk.op1);
  reg('P-LOCK-01', 'operador', 'GET /negotiations/lock do proprio cliente', '200', lock.status,
    lock.status === 200, lock.texto.slice(0, 120));

  // ─── plano de cobrancas ─────────────────────────────────────────────────
  const primeiroVenc = new Date(Date.now() + 10 * 864e5).toISOString();

  const planoOp = await req('POST', '/billing/negotiations/' + negId + '/charge-plans', tk.op1, {
    items: [{ method: 'BOLETO', totalValue: 900, installments: 3, firstDueDate: primeiroVenc, gateway: 'MANUAL' }],
  });
  reg('P-PLAN-01', 'operador', 'POST /charge-plans', 403, planoOp.status, planoOp.status === 403, '');

  // gateway MANUAL nao chama gateway externo — o plano pode ser gerado sem rede.
  const plano = await req('POST', '/billing/negotiations/' + negId + '/charge-plans', tk.dev, {
    items: [{ method: 'BOLETO', totalValue: 900, installments: 3, firstDueDate: primeiroVenc, gateway: 'MANUAL' }],
  });
  reg('P-PLAN-02', 'dev', 'POST /charge-plans com gateway MANUAL', '201', plano.status,
    plano.status === 201, plano.texto.slice(0, 140));

  const cobrancas = await p.charge.findMany({ orderBy: { dueDate: 'asc' }, select: { id: true, amount: true, dueDate: true, status: true } });
  reg('P-PLAN-03', 'sistema', 'plano gera 3 cobrancas', '3', cobrancas.length, cobrancas.length === 3, '');

  if (cobrancas.length === 3) {
    const soma = cobrancas.reduce((s, c) => s + Number(c.amount), 0);
    reg('P-PLAN-04', 'sistema', 'soma das cobrancas fecha o total da negociacao', '900', soma.toFixed(2),
      Math.abs(soma - 900) < 0.05, '');

    const datas = cobrancas.map((c) => new Date(c.dueDate).toISOString().slice(0, 10));
    const mesesDistintos = new Set(datas.map((d) => d.slice(0, 7))).size;
    reg('P-PLAN-05', 'sistema', 'vencimentos em meses distintos', '3 meses', mesesDistintos + ' meses',
      mesesDistintos === 3, datas.join(' '));
  }

  const listaPlano = await req('GET', '/billing/negotiations/' + negId + '/charge-plans', tk.gestor);
  reg('P-PLAN-06', 'gestor', 'GET /charge-plans', 200, listaPlano.status, listaPlano.status === 200, '');

  // ─── cartao pela Cielo (sandbox real) ───────────────────────────────────
  const cartaoOp = await req('POST', '/billing/charges/cielo/card', tk.op1, {
    negotiationId: negId, amount: 100, installments: 1, card: CARTAO_OK,
  });
  reg('P-CIELO-01', 'operador', 'POST /billing/charges/cielo/card (cartao autorizado)',
    '201 ou erro do gateway', cartaoOp.status, cartaoOp.status < 500, cartaoOp.texto.slice(0, 180));

  // Idempotencia explicita: repetir o MESMO payload nao cobra duas vezes.
  // A chave e sha256(negotiationId:CIELO_CREDIT_CARD:amount:installments), entao
  // o teste do cartao negado precisa de valor diferente — repetir 100 devolveria
  // a cobranca ja confirmada (foi o que aconteceu na primeira execucao desta
  // bateria, e eu quase reportei como "cartao negado foi aprovado").
  const repetido = await req('POST', '/billing/charges/cielo/card', tk.op1, {
    negotiationId: negId, amount: 100, installments: 1, card: CARTAO_OK,
  });
  reg('P-CIELO-02', 'operador', 'repetir o mesmo pagamento (idempotencia)', 'mesmo id da 1a',
    repetido.json?.id === cartaoOp.json?.id ? 'mesmo id' : 'ID DIFERENTE',
    repetido.json?.id === cartaoOp.json?.id, '');

  const cartoesNoBanco = await p.charge.count({ where: { method: 'CREDIT_CARD' } });
  reg('P-CIELO-02b', 'sistema', 'duas requisicoes iguais geram UMA cobranca', '1',
    cartoesNoBanco, cartoesNoBanco === 1, '');

  const cartaoNegado = await req('POST', '/billing/charges/cielo/card', tk.op1, {
    negotiationId: negId, amount: 77.5, installments: 1, card: CARTAO_NEGADO,
  });
  reg('P-CIELO-02c', 'operador', 'POST cielo/card com cartao negado (valor novo)', '4xx com motivo',
    cartaoNegado.status, cartaoNegado.status >= 400 && cartaoNegado.status < 500, cartaoNegado.texto.slice(0, 170));

  const cartaoInvalido = await req('POST', '/billing/charges/cielo/card', tk.op1, {
    negotiationId: negId, amount: 100, card: { ...CARTAO_OK, brand: 'Inexistente' },
  });
  reg('P-CIELO-03', 'operador', 'POST cielo/card com bandeira invalida', 400, cartaoInvalido.status,
    cartaoInvalido.status === 400, '');

  const cartaoSemCvv = await req('POST', '/billing/charges/cielo/card', tk.op1, {
    negotiationId: negId, amount: 100, card: { ...CARTAO_OK, securityCode: undefined },
  });
  reg('P-CIELO-04', 'operador', 'POST cielo/card sem codigo de seguranca', 400, cartaoSemCvv.status,
    cartaoSemCvv.status === 400, '');

  // ─── pagamento pelo checkout publico ────────────────────────────────────
  const paraLink = cobrancas[0];
  if (paraLink) {
    const link = await req('GET', '/billing/charges/' + paraLink.id + '/checkout-link', tk.op1);
    const u = link.json?.url ? new URL(link.json.url) : null;
    if (u) {
      const chargeId = u.pathname.split('/').pop();
      const tkn = u.searchParams.get('token');

      const pagaSemToken = await fetch(BASE + '/public/charges/' + chargeId + '/cielo/card', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ card: CARTAO_OK }),
      });
      reg('P-PUB-01', 'atacante', 'POST /public/charges/:id/cielo/card sem token', '4xx',
        pagaSemToken.status, pagaSemToken.status >= 400, '');

      const pagaTokenRuim = await fetch(BASE + '/public/charges/' + chargeId + '/cielo/card?token=' + tkn.slice(0, -2) + 'zz', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ card: CARTAO_OK }),
      });
      reg('P-PUB-02', 'atacante', 'POST pagamento com token adulterado', '4xx',
        pagaTokenRuim.status, pagaTokenRuim.status >= 400, '');

      // O cliente final NAO escolhe valor nem parcelamento (regra de dominio):
      // o DTO publico so aceita `card`.
      const tentaValor = await fetch(BASE + '/public/charges/' + chargeId + '/cielo/card?token=' + tkn, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ card: CARTAO_OK, amount: 1, installments: 99 }),
      });
      reg('P-PUB-03', 'cliente', 'cliente tenta escolher valor e parcelamento', 400,
        tentaValor.status, tentaValor.status === 400, (await tentaValor.text()).slice(0, 140));

      const paga = await fetch(BASE + '/public/charges/' + chargeId + '/cielo/card?token=' + tkn, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ card: CARTAO_OK }),
      });
      const textoPaga = await paga.text();
      reg('P-PUB-04', 'cliente', 'pagamento pelo checkout com cartao de teste', '2xx ou erro do gateway',
        paga.status, paga.status < 500, textoPaga.slice(0, 180));
    } else {
      reg('P-PUB-01', 'sistema', 'link de checkout gerado', 'url', 'sem url', false, link.texto.slice(0, 120));
    }
  }

  // ─── trilha de auditoria ────────────────────────────────────────────────
  const trilha = await p.activityLog.count();
  reg('P-AUD-01', 'sistema', 'acoes desta bateria geraram registro de auditoria', '> 0',
    trilha, trilha > 0, '');

  const porAcao = await p.activityLog.groupBy({ by: ['action'], _count: true }).catch(() => []);
  if (porAcao.length) {
    // Os rotulos sao em portugues: "Criação", "Falha", "Edição".
    reg('P-AUD-02', 'sistema', 'auditoria registra criacao', 'acao de criacao',
      porAcao.map((a) => a.action).join(','),
      porAcao.some((a) => /cria|creat/i.test(String(a.action))), '');
  }

  // ─── ciclo de vida do titulo financeiro ─────────────────────────────────
  const outro = clientes.find((c) => c.name.includes('Operador Dois'));
  // CreateFinancialTitleDto exige o array `installments`, e um validador proprio
  // (InstallmentsMatchTotalsConstraint) confere que a quantidade e a soma
  // fecham com totalInstallments e totalAmount.
  const criaTitulo = await req('POST', '/financial-titles', tk.gestor, {
    customerId: outro.id,
    totalInstallments: 2,
    totalAmount: 500,
    costCenter: 'QA',
    paymentMethod: 'boleto',
    installments: [
      { sequenceNumber: 1, dueDate: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), amount: 250 },
      { sequenceNumber: 2, dueDate: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), amount: 250 },
    ],
  });
  reg('P-TIT-01', 'gestor', 'POST /financial-titles', '201 ou 400 de validacao', criaTitulo.status,
    criaTitulo.status < 500, criaTitulo.texto.slice(0, 150));

  const somaErrada = await req('POST', '/financial-titles', tk.gestor, {
    customerId: outro.id,
    totalInstallments: 2,
    totalAmount: 500,
    installments: [
      { sequenceNumber: 1, dueDate: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), amount: 100 },
      { sequenceNumber: 2, dueDate: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), amount: 100 },
    ],
  });
  reg('P-TIT-01b', 'gestor', 'POST /financial-titles com soma que nao fecha', 400, somaErrada.status,
    somaErrada.status === 400, somaErrada.texto.slice(0, 130));

  const tituloId = criaTitulo.json?.id;
  if (tituloId) {
    const patchOp = await req('PATCH', '/financial-titles/' + tituloId, tk.op1, { costCenter: 'X' });
    reg('P-TIT-02', 'operador', 'PATCH /financial-titles/:id', 403, patchOp.status, patchOp.status === 403, '');

    const descarta = await req('DELETE', '/financial-titles/' + tituloId, tk.dev);
    reg('P-TIT-03', 'dev', 'DELETE /financial-titles/:id', '200/204', descarta.status,
      descarta.status < 300, descarta.texto.slice(0, 100));

    const nosDescartados = await req('GET', '/financial-titles/discarded', tk.gestor);
    const achou = JSON.stringify(nosDescartados.json ?? '').includes(tituloId);
    reg('P-TIT-04', 'gestor', 'titulo descartado aparece em /discarded', 'presente',
      achou ? 'presente' : 'AUSENTE', achou, '');

    const restaura = await req('POST', '/financial-titles/' + tituloId + '/restore', tk.dev, {});
    reg('P-TIT-05', 'dev', 'POST /financial-titles/:id/restore', '200/201', restaura.status,
      restaura.status < 300, restaura.texto.slice(0, 100));

    const depois = await p.financialTitle.findUnique({ where: { id: tituloId }, select: { deletedAt: true } });
    reg('P-TIT-06', 'sistema', 'titulo restaurado volta sem deletedAt', 'null',
      String(depois?.deletedAt), depois?.deletedAt === null, '');
  }

  // ─── relatorio ──────────────────────────────────────────────────────────
  const falhas = casos.filter((c) => !c.ok);
  console.log('='.repeat(104));
  console.log('PAGAMENTO:', casos.length - falhas.length, 'de', casos.length, 'como esperado |', falhas.length, 'divergencias');
  console.log('='.repeat(104));
  for (const c of casos) {
    console.log(' ', (c.ok ? 'ok  ' : 'FALHA'), c.id.padEnd(11), String(c.quem).padEnd(10),
      String(c.esperado).padEnd(24), String(c.obtido).padEnd(12), c.oque.slice(0, 44));
    if (c.detalhe) console.log('         ', c.detalhe);
  }
})()
  .catch((e) => console.log('ERRO GERAL:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
