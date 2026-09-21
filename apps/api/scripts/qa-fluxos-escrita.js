/**
 * Bateria dos fluxos que GRAVAM, contra a API do schema isolado (porta 3002).
 *
 * Nunca rode contra a porta da producao: o script cria negociacao, emite
 * cobranca e envia comprovante. Ele aborta se o banco alvo nao for o schema
 * de teste.
 *
 *   node ./scripts/subir-api-qa.js          (num terminal)
 *   node ./scripts/qa-fluxos-escrita.js     (noutro)
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');

const BASE = 'http://localhost:3002/api';
const SCHEMA = 'qa_teste';

const url = new URL(process.env.DIRECT_URL_SANDBOX);
url.searchParams.set('schema', SCHEMA);
const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });

const casos = [];
function reg(id, quem, oque, esperado, obtido, ok, detalhe) {
  casos.push({ id, quem, oque, esperado, obtido, ok, detalhe: detalhe ?? '' });
}

function token(u) {
  return jwt.sign({ sub: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

async function req(metodo, caminho, tk, corpo) {
  const r = await fetch(BASE + caminho, {
    method: metodo,
    headers: {
      ...(tk ? { Authorization: 'Bearer ' + tk } : {}),
      'Content-Type': 'application/json',
      Origin: 'http://localhost:3000',
    },
    ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* vazio */ }
  return { status: r.status, json, texto: texto.slice(0, 220) };
}

(async () => {
  // Guarda: confirma que a API alvo esta no schema de teste contando os
  // clientes semeados. Producao tem 9 mil; o schema de teste tem 3.
  const clientesNoBanco = await p.customer.count();
  if (clientesNoBanco > 50) {
    console.log('ABORTADO: o banco alvo tem', clientesNoBanco, 'clientes — nao parece o schema de teste.');
    process.exit(1);
  }

  const [dev, gestor, op1, op2] = await Promise.all(
    ['qa.dev@teste.local', 'qa.gestor@teste.local', 'qa.operador@teste.local', 'qa.operador2@teste.local'].map((email) =>
      p.user.findFirst({ where: { email }, select: { id: true, email: true, role: true } }),
    ),
  );
  const tk = { dev: token(dev), gestor: token(gestor), op1: token(op1), op2: token(op2) };

  const clientes = await p.customer.findMany({ select: { id: true, name: true, createdById: true }, orderBy: { name: 'asc' } });
  const livre = clientes.find((c) => c.name.includes('Livre'));
  const doOp1 = clientes.find((c) => c.name.includes('Operador QA'));
  const titulos = await p.financialTitle.findMany({ include: { installments: true } });
  const tituloLivre = titulos.find((t) => t.customerId === livre.id);
  const formas = await p.paymentMethod.findMany();

  console.log('operador 1:', op1.email, '| cliente livre:', livre.name);
  console.log('parcelas do titulo livre:', tituloLivre.installments.length, '| formas de pagamento:', formas.length);
  console.log('');

  // ─── criar negociacao ────────────────────────────────────────────────────
  // Conforme CreateNegotiationDto: originalAmount e calculado no backend a
  // partir das parcelas, nao recebido do cliente. A primeira versao deste
  // script mandava campos inventados (financialTitleId, paymentMethod,
  // firstDueDate) e levava 400 com "property should not exist" — o
  // forbidNonWhitelisted esta ligado, e isso e o comportamento correto.
  const corpoNeg = {
    customerId: livre.id,
    installmentIds: tituloLivre.installments.map((i) => i.id),
    proposedAmount: 900,
    plannedInstallments: 3,
  };

  const cria = await req('POST', '/negotiations', tk.op1, corpoNeg);
  reg('W-NEG-01', 'operador', 'POST /negotiations (cliente livre)', '201/200', cria.status,
    cria.status === 201 || cria.status === 200, cria.status >= 400 ? cria.texto : '');

  const negId = cria.json?.id ?? cria.json?.negotiation?.id ?? null;

  // ─── escopo: o operador 2 nao pode ver a negociacao do operador 1 ────────
  if (negId) {
    const alheia = await req('GET', '/negotiations/' + negId, tk.op2);
    reg('W-NEG-02', 'operador 2', 'GET /negotiations/:id de outro operador', '403 ou 404',
      alheia.status, alheia.status === 403 || alheia.status === 404,
      alheia.status === 200 ? 'VE A NEGOCIACAO DE OUTRO OPERADOR' : '');

    const listaOp2 = await req('GET', '/negotiations', tk.op2);
    const qtdOp2 = (listaOp2.json?.data ?? listaOp2.json ?? []).length;
    reg('W-NEG-03', 'operador 2', 'GET /negotiations (lista propria)', '0 itens', qtdOp2 + ' itens', qtdOp2 === 0, '');

    // ─── trava de concorrencia ────────────────────────────────────────────
    const duplicada = await req('POST', '/negotiations', tk.op2, corpoNeg);
    reg('W-NEG-04', 'operador 2', 'POST /negotiations no mesmo cliente/parcelas', 'recusado (4xx)',
      duplicada.status, duplicada.status >= 400,
      duplicada.status < 400 ? 'CRIOU SEGUNDA NEGOCIACAO NAS MESMAS PARCELAS' : duplicada.texto.slice(0, 80));

    // ─── aprovacao manual: operador nao, gestor sim ───────────────────────
    const apOp = await req('POST', '/negotiations/' + negId + '/manual-approval', tk.op1, {});
    reg('W-NEG-05', 'operador', 'POST manual-approval', 403, apOp.status, apOp.status === 403, '');

    // ─── notas ────────────────────────────────────────────────────────────
    const nota = await req('POST', '/negotiations/' + negId + '/notes', tk.op1, { content: 'Nota de teste QA' });
    reg('W-NEG-06', 'operador', 'POST /negotiations/:id/notes', '201/200', nota.status,
      nota.status === 201 || nota.status === 200, nota.status >= 400 ? nota.texto : '');

    const notas = await req('GET', '/negotiations/' + negId + '/notes', tk.op1);
    const qtdNotas = (notas.json?.data ?? notas.json ?? []).length;
    reg('W-NEG-07', 'operador', 'GET /negotiations/:id/notes', '>= 1', qtdNotas, qtdNotas >= 1, '');

    // ─── cobranca ─────────────────────────────────────────────────────────
    // CreateChargeDto exige method (enum ChargeMethod, maiusculo) e dueDate
    // em ISO 8601 — a primeira versao mandava so negotiationId e amount.
    const vencimento = new Date(Date.now() + 7 * 864e5).toISOString();
    for (const [id, rota, metodo, oque] of [
      ['W-COB-01', '/billing/charges', 'PIX', 'pix'],
      ['W-COB-02', '/billing/charges', 'BOLETO', 'boleto'],
    ]) {
      const c = await req('POST', rota, tk.op1, {
        negotiationId: negId, amount: 300, method: metodo, dueDate: vencimento,
      });
      reg(id, 'operador', 'POST ' + rota + ' method=' + metodo, '201 ou erro de gateway',
        c.status, c.status < 500, c.texto.slice(0, 110));
    }

    // ─── link de checkout ─────────────────────────────────────────────────
    const cobrancas = await p.charge.findMany({ select: { id: true } }).catch(() => []);
    if (cobrancas.length) {
      const link = await req('GET', '/billing/charges/' + cobrancas[0].id + '/checkout-link', tk.op1);
      reg('W-CHK-01', 'operador', 'GET checkout-link', 200, link.status, link.status === 200, link.texto.slice(0, 110));

      if (link.json?.url) {
        const u = new URL(link.json.url);
        const chargeId = u.pathname.split('/').pop();
        const tkn = u.searchParams.get('token');

        const pub = await fetch(BASE + '/public/charges/' + chargeId + '?token=' + tkn);
        reg('W-CHK-02', 'publico', 'GET /public/charges/:id com token valido', 200, pub.status, pub.status === 200, '');

        const adulterado = await fetch(BASE + '/public/charges/' + chargeId + '?token=' + tkn.slice(0, -2) + 'xx');
        reg('W-CHK-03', 'atacante', 'GET /public/charges/:id com token adulterado', '4xx',
          adulterado.status, adulterado.status >= 400, adulterado.status === 200 ? 'ACEITOU TOKEN ADULTERADO' : '');

        const semToken = await fetch(BASE + '/public/charges/' + chargeId);
        reg('W-CHK-04', 'atacante', 'GET /public/charges/:id sem token', '4xx',
          semToken.status, semToken.status >= 400, semToken.status === 200 ? 'ACEITOU SEM TOKEN' : '');
      }
    } else {
      reg('W-CHK-01', 'operador', 'GET checkout-link', 'cobranca criada', 'nenhuma cobranca no banco', false,
        'os testes de cobranca falharam antes');
    }

    // ─── comprovante ──────────────────────────────────────────────────────
    // CreateReceiptDto: o campo e fileUrl (nao fileContent), e o prefixo do
    // data URI tem de estar na lista de MIME permitidos.
    const base64 = 'data:image/png;base64,' + Buffer.from('teste-qa').toString('base64');
    const comp = await req('POST', '/receipts', tk.op1, {
      negotiationId: negId, fileName: 'comprovante-qa.png', fileUrl: base64,
    });
    reg('W-REC-01', 'operador', 'POST /receipts', '201 ou 400 de validacao', comp.status, comp.status < 500, comp.texto.slice(0, 110));

    const tipoRuim = await req('POST', '/receipts', tk.op1, {
      negotiationId: negId, fileName: 'x.exe',
      fileUrl: 'data:application/x-msdownload;base64,' + Buffer.from('MZ').toString('base64'),
    });
    reg('W-REC-05', 'operador', 'POST /receipts com MIME nao permitido', 400, tipoRuim.status,
      tipoRuim.status === 400, tipoRuim.status !== 400 ? 'ACEITOU EXECUTAVEL' : '');

    const grande = await req('POST', '/receipts', tk.op1, {
      negotiationId: negId, fileName: 'grande.png',
      fileUrl: 'data:image/png;base64,' + 'A'.repeat(11 * 1024 * 1024),
    });
    reg('W-REC-06', 'operador', 'POST /receipts acima do limite (~11MB)', '400 ou 413',
      grande.status, grande.status === 400 || grande.status === 413, '');

    const filaOp = await req('GET', '/receipts', tk.op1);
    reg('W-REC-02', 'operador', 'GET /receipts (fila geral)', 403, filaOp.status, filaOp.status === 403, '');

    const doNeg = await req('GET', '/receipts?negotiationId=' + negId, tk.op1);
    reg('W-REC-03', 'operador', 'GET /receipts?negotiationId (proprio)', 200, doNeg.status, doNeg.status === 200, '');

    const alheio = await req('GET', '/receipts?negotiationId=' + negId, tk.op2);
    reg('W-REC-04', 'operador 2', 'GET /receipts?negotiationId de outro', '4xx ou vazio',
      alheio.status, alheio.status >= 400 || (alheio.json?.data ?? alheio.json ?? []).length === 0,
      alheio.status === 200 ? 'retornou ' + ((alheio.json?.data ?? alheio.json ?? []).length) + ' itens' : '');

    // ─── ciclo de vida, pelo gestor ───────────────────────────────────────
    const fecha = await req('PUT', '/negotiations/' + negId + '/close', tk.gestor, {});
    reg('W-NEG-08', 'gestor', 'PUT /negotiations/:id/close', '200 ou 4xx de regra', fecha.status, fecha.status < 500, fecha.texto.slice(0, 110));

    const arquiva = await req('PUT', '/negotiations/' + negId + '/archive', tk.gestor, {});
    reg('W-NEG-09', 'gestor', 'PUT /negotiations/:id/archive', '200 ou 4xx de regra', arquiva.status, arquiva.status < 500, arquiva.texto.slice(0, 110));

    const apaga = await req('DELETE', '/negotiations/' + negId, tk.gestor);
    reg('W-NEG-10', 'gestor', 'DELETE /negotiations/:id', 403, apaga.status, apaga.status === 403, '');

    const apagaDev = await req('DELETE', '/negotiations/' + negId, tk.dev);
    reg('W-NEG-11', 'dev', 'DELETE /negotiations/:id', '200/204', apagaDev.status,
      apagaDev.status === 200 || apagaDev.status === 204, apagaDev.texto.slice(0, 110));
  }

  // ─── validacao de entrada ────────────────────────────────────────────────
  for (const [id, corpo, oque] of [
    ['W-VAL-01', {}, 'corpo vazio'],
    ['W-VAL-02', { ...corpoNeg, proposedAmount: -1 }, 'valor negativo'],
    // @Min(0) aceita zero de proposito (negociacao com perdao total do valor),
    // entao o caso de borda aqui e o texto no lugar do numero.
    ['W-VAL-03', { ...corpoNeg, proposedAmount: 'muito' }, 'valor nao numerico'],
    ['W-VAL-04', { ...corpoNeg, campoInventado: 'x' }, 'campo desconhecido'],
    ['W-VAL-05', { ...corpoNeg, customerId: 'nao-e-uuid' }, 'id malformado'],
  ]) {
    const r = await req('POST', '/negotiations', tk.op1, corpo);
    reg(id, 'operador', 'POST /negotiations — ' + oque, 400, r.status, r.status === 400, r.status !== 400 ? r.texto.slice(0, 90) : '');
  }

  // ─── relatorio ───────────────────────────────────────────────────────────
  const falhas = casos.filter((c) => !c.ok);
  console.log('='.repeat(104));
  console.log('ESCRITA:', casos.length - falhas.length, 'de', casos.length, 'como esperado |', falhas.length, 'divergencias');
  console.log('='.repeat(104));
  for (const c of casos) {
    console.log(' ', (c.ok ? 'ok  ' : 'FALHA'), c.id.padEnd(10), String(c.quem).padEnd(11),
      String(c.esperado).padEnd(22), String(c.obtido).padEnd(10), c.oque.slice(0, 44));
    if (c.detalhe) console.log('        ', c.detalhe);
  }
})()
  .catch((e) => console.log('ERRO GERAL:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
