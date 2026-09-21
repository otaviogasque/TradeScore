/**
 * Segunda bateria contra o schema isolado (porta 3002): webhooks, aprovacao de
 * desconto, ciclo de vida da cobranca, blacklist, enderecos, CSRF, limite de
 * requisicoes e IDOR em notificacoes.
 *
 * Complementa qa-fluxos-escrita.js, que cobre criacao de negociacao, cobranca,
 * comprovante e checkout.
 *
 *   node ./scripts/subir-api-qa.js       (num terminal)
 *   node ./scripts/qa-fluxos-regras.js   (noutro)
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const BASE = 'http://localhost:3002/api';
const SCHEMA = 'qa_teste';

const url = new URL(process.env.DIRECT_URL_SANDBOX);
url.searchParams.set('schema', SCHEMA);
const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });

let segredos = {};
try {
  segredos = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'qa-segredos.json'), 'utf8'));
} catch {
  console.log('AVISO: qa-segredos.json nao encontrado — suba a API com subir-api-qa.js');
}

const casos = [];
const reg = (id, quem, oque, esperado, obtido, ok, detalhe) =>
  casos.push({ id, quem, oque, esperado, obtido, ok, detalhe: detalhe ?? '' });

const token = (u) =>
  jwt.sign({ sub: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' });

async function req(metodo, caminho, tk, corpo, headers = {}) {
  const r = await fetch(BASE + caminho, {
    method: metodo,
    headers: {
      ...(tk ? { Authorization: 'Bearer ' + tk } : {}),
      'Content-Type': 'application/json',
      Origin: 'http://localhost:3000',
      ...headers,
    },
    ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {}),
  });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* vazio */ }
  return { status: r.status, json, texto: texto.slice(0, 200) };
}

(async () => {
  if ((await p.customer.count()) > 50) {
    console.log('ABORTADO: banco alvo nao parece o schema de teste.');
    process.exit(1);
  }

  const [dev, gestor, op1, op2] = await Promise.all(
    ['qa.dev@teste.local', 'qa.gestor@teste.local', 'qa.operador@teste.local', 'qa.operador2@teste.local'].map((email) =>
      p.user.findFirst({ where: { email }, select: { id: true, email: true, role: true } }),
    ),
  );
  const tk = { dev: token(dev), gestor: token(gestor), op1: token(op1), op2: token(op2) };

  // ─── CSRF: Origin exato ─────────────────────────────────────────────────
  for (const [id, origem, esperado, oque] of [
    ['R-CSRF-01', 'http://localhost:3000', 'passa', 'origem permitida'],
    ['R-CSRF-02', 'https://trade-score-web.vercel.app.attacker.com', 403, 'origem com sufixo malicioso'],
    ['R-CSRF-03', 'https://attacker.com', 403, 'origem desconhecida'],
  ]) {
    const r = await req('POST', '/negotiations', tk.op1, {}, { Origin: origem });
    const ok = esperado === 403 ? r.status === 403 : r.status !== 403;
    reg(id, 'operador', 'POST com Origin ' + oque, esperado === 403 ? '403' : 'nao 403', r.status, ok,
      !ok ? r.texto.slice(0, 90) : '');
  }

  // ─── blacklist impede negociar ──────────────────────────────────────────
  const clientes = await p.customer.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } });
  const titulos = await p.financialTitle.findMany({ include: { installments: true } });
  const alvo = clientes.find((c) => c.name.includes('Operador Dois'));
  const tituloAlvo = titulos.find((t) => t.customerId === alvo.id);

  const poeBlacklist = await req('POST', '/customers/' + alvo.id + '/blacklist', tk.gestor, { reason: 'Teste QA' });
  reg('R-BL-01', 'gestor', 'POST /customers/:id/blacklist', '200/201', poeBlacklist.status,
    poeBlacklist.status < 300, poeBlacklist.texto.slice(0, 100));

  const negBlacklist = await req('POST', '/negotiations', tk.op1, {
    customerId: alvo.id,
    installmentIds: tituloAlvo.installments.map((i) => i.id),
    proposedAmount: 900,
  });
  reg('R-BL-02', 'operador', 'POST /negotiations com cliente na blacklist', 'recusado (4xx)',
    negBlacklist.status, negBlacklist.status >= 400,
    negBlacklist.status < 400 ? 'NEGOCIOU CLIENTE NA BLACKLIST' : negBlacklist.texto.slice(0, 90));

  const tiraBlacklist = await req('DELETE', '/customers/' + alvo.id + '/blacklist', tk.gestor);
  reg('R-BL-03', 'gestor', 'DELETE /customers/:id/blacklist', '200/204', tiraBlacklist.status,
    tiraBlacklist.status < 300, tiraBlacklist.texto.slice(0, 90));

  const negDepois = await req('POST', '/negotiations', tk.op1, {
    customerId: alvo.id,
    installmentIds: tituloAlvo.installments.map((i) => i.id),
    proposedAmount: 900,
  });
  reg('R-BL-04', 'operador', 'POST /negotiations apos sair da blacklist', '201', negDepois.status,
    negDepois.status === 201, negDepois.texto.slice(0, 90));

  const negComDesconto = negDepois.json?.id;

  // ─── aprovacao de desconto acima do limite ──────────────────────────────
  // O schema de teste comeca sem settings; o limite de desconto entra por aqui
  // para o caso seguinte medir o comportamento com teto conhecido.
  const poeLimite = await req('PUT', '/settings/max_discount_percent', tk.gestor, { value: '20' });
  reg('R-DESC-00', 'gestor', 'PUT /settings/max_discount_percent', '200/201', poeLimite.status,
    poeLimite.status < 300, poeLimite.texto.slice(0, 100));

  const cliente3 = clientes.find((c) => c.name.includes('Operador QA'));
  const titulo3 = titulos.find((t) => t.customerId === cliente3.id);
  const negDesc = await req('POST', '/negotiations', tk.op1, {
    customerId: cliente3.id,
    installmentIds: titulo3.installments.map((i) => i.id),
    proposedAmount: 90, // 90% de desconto sobre 900
    discountPercent: 90,
  });
  reg('R-DESC-01', 'operador', 'POST /negotiations com 90% de desconto', '201', negDesc.status,
    negDesc.status === 201, negDesc.texto.slice(0, 100));

  if (negDesc.json?.id) {
    const n = await p.negotiation.findUnique({
      where: { id: negDesc.json.id },
      select: { discountApprovalStatus: true, status: true },
    });
    reg('R-DESC-02', 'sistema', 'desconto alto entra como pendente de aprovacao', 'PENDING/pendente',
      String(n?.discountApprovalStatus), /pend/i.test(String(n?.discountApprovalStatus)),
      'status da negociacao: ' + n?.status);

    // ReviewDiscountApprovalDto: o campo e `decision`, com 'approved' ou
    // 'rejected' — a primeira versao mandava { approved: true } e levava 400.
    const revisaOp = await req('PUT', '/negotiations/' + negDesc.json.id + '/discount-approval', tk.op1, { decision: 'approved' });
    reg('R-DESC-03', 'operador', 'PUT /discount-approval', 403, revisaOp.status, revisaOp.status === 403, '');

    const revisaGestor = await req('PUT', '/negotiations/' + negDesc.json.id + '/discount-approval', tk.gestor, { decision: 'approved' });
    const revisaInvalida = await req('PUT', '/negotiations/' + negDesc.json.id + '/discount-approval', tk.gestor, { decision: 'talvez' });
    reg('R-DESC-05', 'gestor', 'PUT /discount-approval com decisao invalida', 400, revisaInvalida.status,
      revisaInvalida.status === 400, '');
    reg('R-DESC-04', 'gestor', 'PUT /discount-approval', '200', revisaGestor.status,
      revisaGestor.status === 200, revisaGestor.texto.slice(0, 100));
  }

  // ─── ciclo de vida da cobranca ──────────────────────────────────────────
  if (negComDesconto) {
    const vencimento = new Date(Date.now() + 7 * 864e5).toISOString();
    const cob = await req('POST', '/billing/charges', tk.op1, {
      negotiationId: negComDesconto, amount: 300, method: 'PIX', dueDate: vencimento,
    });
    const chargeId = cob.json?.charge?.id ?? cob.json?.id;
    reg('R-COB-01', 'operador', 'POST /billing/charges', 201, cob.status, cob.status === 201, cob.texto.slice(0, 90));

    if (chargeId) {
      const verOp = await req('GET', '/billing/charges/' + chargeId, tk.op1);
      reg('R-COB-02', 'operador', 'GET /billing/charges/:id', 403, verOp.status, verOp.status === 403, '');

      const verGestor = await req('GET', '/billing/charges/' + chargeId, tk.gestor);
      reg('R-COB-03', 'gestor', 'GET /billing/charges/:id', 200, verGestor.status, verGestor.status === 200, '');

      const confirmaOp = await req('POST', '/billing/charges/' + chargeId + '/confirm-manual', tk.op1, {});
      reg('R-COB-04', 'operador', 'POST /confirm-manual', 403, confirmaOp.status, confirmaOp.status === 403, '');

      const confirmaGestor = await req('POST', '/billing/charges/' + chargeId + '/confirm-manual', tk.gestor, {});
      reg('R-COB-05', 'gestor', 'POST /confirm-manual', '200 ou 4xx de regra', confirmaGestor.status,
        confirmaGestor.status < 500, confirmaGestor.texto.slice(0, 100));

      // Cancelar cobranca PENDENTE deve funcionar.
      const cancelaPendente = await req('POST', '/billing/charges/' + chargeId + '/cancel', tk.dev, {});
      reg('R-COB-06', 'dev', 'POST /cancel numa cobranca pendente', '200/201', cancelaPendente.status,
        cancelaPendente.status < 300, cancelaPendente.texto.slice(0, 90));

      // Cancelar cobranca CONFIRMADA nao deve. O estado confirmado so se
      // alcanca com gateway real, entao e forcado no banco — e a unica forma de
      // exercitar a regra, e o que importa aqui e a regra, nao o caminho.
      const cobConfirmada = await req('POST', '/billing/charges', tk.op1, {
        negotiationId: negComDesconto, amount: 150, method: 'PIX', dueDate: vencimento,
      });
      const idConfirmada = cobConfirmada.json?.charge?.id ?? cobConfirmada.json?.id;
      if (idConfirmada) {
        await p.charge.update({ where: { id: idConfirmada }, data: { status: 'CONFIRMED' } });
        const cancelaPaga = await req('POST', '/billing/charges/' + idConfirmada + '/cancel', tk.dev, {});
        reg('R-COB-06b', 'dev', 'POST /cancel numa cobranca CONFIRMADA', 'recusado (4xx)',
          cancelaPaga.status, cancelaPaga.status >= 400,
          cancelaPaga.status < 400 ? 'CANCELOU COBRANCA CONFIRMADA' : cancelaPaga.texto.slice(0, 90));

        const depois = await p.charge.findUnique({ where: { id: idConfirmada }, select: { status: true } });
        reg('R-COB-06c', 'sistema', 'cobranca confirmada segue CONFIRMED apos tentativa de cancelar',
          'CONFIRMED', depois?.status, depois?.status === 'CONFIRMED', '');
      }

      const tentativa = await req('POST', '/billing/charges/' + chargeId + '/attempts', tk.gestor, {});
      reg('R-COB-07', 'gestor', 'POST /attempts', 403, tentativa.status, tentativa.status === 403, '');
    }
  }

  // ─── webhook Asaas ──────────────────────────────────────────────────────
  const evento = { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_qa_teste', status: 'RECEIVED' } };
  for (const [id, headers, esperado, oque] of [
    ['R-WH-01', {}, '4xx', 'sem header de token'],
    ['R-WH-02', { 'asaas-access-token': 'token-errado' }, '4xx', 'token errado'],
    ['R-WH-03', { 'asaas-access-token': segredos.ASAAS_WEBHOOK_TOKEN ?? 'x' }, 'aceito (2xx) ou erro de regra', 'token correto'],
  ]) {
    const r = await fetch(BASE + '/public/webhooks/asaas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(evento),
    });
    const ok = esperado === '4xx' ? r.status >= 400 && r.status < 500 : r.status < 500;
    reg(id, 'webhook', 'POST /public/webhooks/asaas — ' + oque, esperado, r.status, ok,
      !ok ? (await r.text()).slice(0, 90) : '');
  }

  // ─── IDOR em notificacoes ───────────────────────────────────────────────
  const notif = await p.notification.create({
    data: { userId: op1.id, title: 'QA', message: 'teste', type: 'INFO' },
  }).catch(() => null);
  if (notif) {
    const alheia = await req('PATCH', '/notifications/' + notif.id + '/read', tk.op2, {});
    reg('R-NOT-01', 'operador 2', 'PATCH /notifications/:id/read de outro usuario', '404/403',
      alheia.status, alheia.status === 404 || alheia.status === 403,
      alheia.status < 300 ? 'MARCOU NOTIFICACAO DE OUTRO COMO LIDA' : '');

    const propria = await req('PATCH', '/notifications/' + notif.id + '/read', tk.op1, {});
    reg('R-NOT-02', 'operador', 'PATCH /notifications/:id/read propria', '200/204', propria.status,
      propria.status < 300, propria.texto.slice(0, 90));
  }

  // ─── endereco principal unico ───────────────────────────────────────────
  // `isPrimary` nao existe no DTO — o endereco principal e definido por
  // PATCH /addresses/:id/primary, nao na criacao.
  const end1 = await req('POST', '/customers/' + cliente3.id + '/addresses', tk.op1, {
    street: 'Rua A', number: '1', city: 'SP', state: 'SP', zipCode: '01000000',
  });
  reg('R-END-01', 'operador', 'POST /customers/:id/addresses', '201 ou 400 de validacao',
    end1.status, end1.status < 500, end1.texto.slice(0, 110));

  const end2 = await req('POST', '/customers/' + cliente3.id + '/addresses', tk.op1, {
    street: 'Rua B', number: '2', city: 'SP', state: 'SP', zipCode: '02000000',
  });
  const id1 = end1.json?.id, id2 = end2.json?.id;
  if (id1 && id2) {
    await req('PATCH', '/customers/' + cliente3.id + '/addresses/' + id1 + '/primary', tk.op1, {});
    await req('PATCH', '/customers/' + cliente3.id + '/addresses/' + id2 + '/primary', tk.op1, {});
    const principais = await p.address.count({ where: { customerId: cliente3.id, isPrimary: true } });
    reg('R-END-02', 'sistema', 'apenas UM endereco principal apos trocar', '1', principais, principais === 1,
      principais > 1 ? 'DOIS ENDERECOS PRINCIPAIS AO MESMO TEMPO' : '');
  } else {
    reg('R-END-02', 'sistema', 'apenas UM endereco principal apos trocar', '1', 'enderecos nao criados', false,
      'end1=' + end1.status + ' end2=' + end2.status);
  }

  // ─── limite de requisicoes ──────────────────────────────────────────────
  let bloqueios = 0;
  for (let i = 0; i < 120; i++) {
    const r = await req('GET', '/auth/me', tk.op1);
    if (r.status === 429) bloqueios++;
  }
  reg('R-RATE-01', 'operador', '120 GET /auth/me seguidos', 'alguma 429', bloqueios + ' bloqueios',
    bloqueios > 0, bloqueios === 0 ? 'limite global de 100/min nao disparou' : '');

  // ─── relatorio ──────────────────────────────────────────────────────────
  const falhas = casos.filter((c) => !c.ok);
  console.log('='.repeat(104));
  console.log('REGRAS:', casos.length - falhas.length, 'de', casos.length, 'como esperado |', falhas.length, 'divergencias');
  console.log('='.repeat(104));
  for (const c of casos) {
    console.log(' ', (c.ok ? 'ok  ' : 'FALHA'), c.id.padEnd(11), String(c.quem).padEnd(11),
      String(c.esperado).padEnd(26), String(c.obtido).padEnd(14), c.oque.slice(0, 46));
    if (c.detalhe) console.log('         ', c.detalhe);
  }
})()
  .catch((e) => console.log('ERRO GERAL:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
