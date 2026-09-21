/**
 * Bateria de RBAC contra a API local (codigo novo), com token assinado.
 *
 * SEGURANCA DE DADO: o banco e o mesmo da producao. Por isso a bateria roda
 * apenas (a) GET e (b) chamadas cuja expectativa e 403/401 — que por definicao
 * nao gravam. Qualquer caso que passaria e gravaria fica marcado como
 * 'PULADO_ESCRITA' e nao e executado.
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');

const BASE = 'http://localhost:3001/api';
const p = new PrismaClient();

function token(user) {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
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
  let texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* html/vazio */ }
  return { status: r.status, json, texto: texto.slice(0, 200) };
}

const resultados = [];
function registra(id, papel, o_que, esperado, obtido, ok, obs) {
  resultados.push({ id, papel, o_que, esperado, obtido, ok, obs });
}

(async () => {
  const [op, gestor, dev] = await Promise.all([
    p.user.findFirst({ where: { email: 'ld21@tradestars.com.br' }, select: { id: true, email: true, role: true } }),
    p.user.findFirst({ where: { role: 'MANAGER', status: 'ACTIVE', deletedAt: null }, select: { id: true, email: true, role: true } }),
    p.user.findFirst({ where: { role: 'DEV', status: 'ACTIVE', deletedAt: null }, select: { id: true, email: true, role: true } }),
  ]);
  const tk = { operador: token(op), gestor: token(gestor), dev: token(dev) };
  console.log('operador:', op.email, '| gestor:', gestor.email, '| dev:', dev.email);
  console.log();

  // ─── casos de NEGACAO para operador (nao gravam) ─────────────────────────
  const negacoesOperador = [
    ['RB-OP-04', 'POST', '/negotiations/00000000-0000-0000-0000-000000000000/manual-approval', 403, 'marcar adimplente'],
    ['RB-OP-05', 'DELETE', '/negotiations/00000000-0000-0000-0000-000000000000', 403, 'apagar negociacao'],
    ['RB-OP-06a', 'GET', '/reports/summary', 403, 'relatorio resumo'],
    ['RB-OP-06b', 'GET', '/reports/negotiations-by-status', 403, 'relatorio por status'],
    ['RB-OP-07a', 'GET', '/users', 403, 'listar usuarios'],
    ['RB-OP-07b', 'GET', '/users/' + dev.id, 403, 'ver usuario'],
    ['RB-OP-08', 'GET', '/audit', 403, 'auditoria'],
    ['RB-OP-08b', 'GET', '/audit/stats', 403, 'estatisticas de auditoria'],
    ['RB-OP-09a', 'POST', '/billing/charges/x/cancel', 403, 'cancelar cobranca'],
    ['RB-OP-09b', 'POST', '/billing/charges/x/refresh', 403, 'atualizar cobranca no gateway'],
    ['RB-OP-10', 'PATCH', '/receipts/x/status', 403, 'validar comprovante'],
    ['RB-OP-12', 'PUT', '/settings/x', 403, 'alterar configuracao'],
    ['RB-OP-13a', 'POST', '/payment-methods', 403, 'criar forma de pagamento'],
    ['RB-OP-13b', 'DELETE', '/payment-methods/x', 403, 'apagar forma de pagamento'],
    ['RB-OP-14a', 'POST', '/campaigns', 403, 'criar campanha'],
    ['RB-OP-14b', 'DELETE', '/campaigns/x', 403, 'apagar campanha'],
    ['DIV-01', 'PUT', '/negotiations/00000000-0000-0000-0000-000000000000', 403, 'editar negociacao'],
    ['DIV-02', 'PUT', '/customers/00000000-0000-0000-0000-000000000000', 403, 'editar cliente'],
    ['RB-OP-15', 'GET', '/financial-titles/discarded', 403, 'titulos descartados'],
    ['RB-OP-16', 'GET', '/negotiations/discarded', 403, 'negociacoes descartadas'],
    ['RB-OP-17', 'POST', '/financial-sync/run', 403, 'disparar sync'],
    ['RB-OP-18', 'GET', '/financial-sync/runs', 403, 'historico de sync'],
    ['RB-OP-19', 'DELETE', '/financial-titles/x', 403, 'apagar titulo'],
    ['RB-OP-20', 'POST', '/notifications', 403, 'criar notificacao'],
    ['RB-OP-21', 'POST', '/guide/sections', 403, 'criar secao da doc'],
    ['RB-OP-22', 'GET', '/billing/payments', 403, 'pagamentos do billing'],
    ['RB-OP-23', 'GET', '/billing/charges/x', 403, 'ver cobranca'],
    ['RB-OP-24', 'DELETE', '/users/' + dev.id, 403, 'apagar usuario'],
    ['RB-OP-25', 'PUT', '/users/' + dev.id + '/permissions', 403, 'editar permissoes'],
  ];

  for (const [id, metodo, caminho, esperado, oque] of negacoesOperador) {
    const r = await req(metodo, caminho, tk.operador);
    registra(id, 'operador', metodo + ' ' + caminho + '  (' + oque + ')', esperado, r.status, r.status === esperado, r.status !== esperado ? r.texto.slice(0, 90) : '');
  }

  // ─── leituras que o operador DEVE conseguir ──────────────────────────────
  const leiturasOperador = [
    ['RB-OP-26', '/dashboard/stats', 200, 'dashboard'],
    ['RB-OP-27', '/customers?limit=5', 200, 'listar clientes'],
    ['RB-OP-28', '/negotiations?limit=5', 200, 'listar negociacoes'],
    ['RB-OP-29', '/financial-titles?limit=5', 200, 'listar titulos'],
    ['RB-OP-30', '/campaigns', 200, 'listar campanhas'],
    ['RB-OP-31', '/payment-methods', 200, 'listar formas de pagamento'],
    ['RB-OP-32', '/notifications', 200, 'notificacoes'],
    ['DIV-07', '/notifications', 200, 'notificacoes (escondidas no menu)'],
    ['RB-OP-33', '/settings', 200, 'ler configuracoes'],
    ['DIV-08', '/commissions', 200, 'comissoes'],
    ['RB-OP-34', '/commissions/rules', 200, 'regras de comissao'],
    ['RB-OP-35', '/receipts', 200, 'listar comprovantes'],
    ['RB-OP-36', '/payments', 200, 'listar pagamentos (legado)'],
    ['RB-OP-37', '/guide/sections', 200, 'ler documentacao'],
    ['RB-OP-38', '/auth/me', 200, 'proprio perfil'],
  ];

  for (const [id, caminho, esperado, oque] of leiturasOperador) {
    const r = await req('GET', caminho, tk.operador);
    registra(id, 'operador', 'GET ' + caminho + '  (' + oque + ')', esperado, r.status, r.status === esperado, r.status !== esperado ? r.texto.slice(0, 90) : '');
  }

  // ─── escopo: operador ve menos que o dev? ────────────────────────────────
  for (const [id, caminho, oque] of [
    ['OBS-02', '/dashboard/stats', 'total de inadimplentes'],
    ['DIV-08b', '/commissions', 'comissoes'],
    ['RB-OP-39', '/customers?limit=1', 'total de clientes'],
    ['RB-OP-40', '/negotiations?limit=1', 'total de negociacoes'],
  ]) {
    const [ro, rd] = await Promise.all([req('GET', caminho, tk.operador), req('GET', caminho, tk.dev)]);
    const extrai = (j) => {
      if (!j) return null;
      if (j.kpis) return j.kpis.totalCustomers;
      if (typeof j.total === 'number') return j.total;
      if (Array.isArray(j)) return j.length;
      if (Array.isArray(j.data)) return (j.meta && j.meta.total) ?? j.data.length;
      return JSON.stringify(j).length;
    };
    const vo = extrai(ro.json), vd = extrai(rd.json);
    registra(id, 'operador vs dev', 'GET ' + caminho + '  (' + oque + ')', 'operador < dev', vo + ' vs ' + vd,
      vo !== null && vd !== null && vo < vd, vo === vd ? 'MESMO VALOR — escopo nao aplicado?' : '');
  }

  // ─── gestor ──────────────────────────────────────────────────────────────
  for (const [id, metodo, caminho, esperado, oque] of [
    ['RB-GE-02', 'DELETE', '/negotiations/00000000-0000-0000-0000-000000000000', 403, 'apagar negociacao'],
    ['RB-GE-06', 'GET', '/audit', 403, 'auditoria'],
    ['RB-GE-07', 'POST', '/financial-sync/run', 403, 'disparar sync'],
    ['RB-GE-08', 'DELETE', '/financial-titles/x', 403, 'apagar titulo'],
    ['RB-GE-09', 'POST', '/guide/sections', 403, 'criar secao da doc'],
    ['RB-GE-11', 'POST', '/billing/charges/x/attempts', 403, 'registrar tentativa'],
    ['RB-GE-05', 'GET', '/users', 200, 'listar usuarios'],
    ['RB-GE-12', 'GET', '/reports/summary', 200, 'relatorios'],
    ['RB-GE-13', 'GET', '/financial-sync/runs', 200, 'historico de sync'],
    ['RB-GE-14', 'GET', '/billing/payments', 200, 'pagamentos do billing'],
  ]) {
    const r = await req(metodo, caminho, tk.gestor);
    registra(id, 'gestor', metodo + ' ' + caminho + '  (' + oque + ')', esperado, r.status, r.status === esperado, r.status !== esperado ? r.texto.slice(0, 90) : '');
  }

  // ─── autenticacao e CSRF ────────────────────────────────────────────────
  const semToken = await req('GET', '/negotiations', null);
  registra('AUTH-10', 'anonimo', 'GET /negotiations sem token', 401, semToken.status, semToken.status === 401, '');

  const tokenLixo = await req('GET', '/negotiations', 'lixo.invalido.xxx');
  registra('AUTH-10b', 'anonimo', 'GET /negotiations com token invalido', 401, tokenLixo.status, tokenLixo.status === 401, '');

  const expirado = jwt.sign({ sub: op.id, email: op.email, role: op.role }, process.env.JWT_SECRET, { expiresIn: '-1h' });
  const rExp = await req('GET', '/negotiations', expirado);
  registra('AUTH-05b', 'operador', 'GET /negotiations com token expirado', 401, rExp.status, rExp.status === 401, '');

  const outroSegredo = jwt.sign({ sub: op.id, email: op.email, role: 'ADMIN' }, 'segredo-errado', { expiresIn: '1h' });
  const rForjado = await req('GET', '/audit', outroSegredo);
  registra('AUTH-14', 'atacante', 'GET /audit com JWT assinado por outro segredo', 401, rForjado.status, rForjado.status === 401, '');

  // Escalada de papel pelo proprio token: o JwtStrategy le o papel do BANCO,
  // nao do payload — este caso prova isso.
  const forjadoAdmin = jwt.sign({ sub: op.id, email: op.email, role: 'ADMIN' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const rEscalada = await req('GET', '/audit', forjadoAdmin);
  registra('SEC-01', 'operador', 'GET /audit com role=ADMIN forjado no proprio JWT', 403, rEscalada.status, rEscalada.status === 403,
    rEscalada.status === 200 ? 'ESCALADA DE PRIVILEGIO' : '');

  // ─── relatorio ──────────────────────────────────────────────────────────
  const falhas = resultados.filter((r) => !r.ok);
  console.log('='.repeat(100));
  console.log('RESULTADO:', resultados.length - falhas.length, 'de', resultados.length, 'como esperado |', falhas.length, 'divergencias');
  console.log('='.repeat(100));

  if (falhas.length) {
    console.log('\nDIVERGENCIAS:');
    for (const f of falhas) {
      console.log('\n  [' + f.id + '] ' + f.papel);
      console.log('    ' + f.o_que);
      console.log('    esperado: ' + f.esperado + '   obtido: ' + f.obtido);
      if (f.obs) console.log('    ' + f.obs);
    }
  }

  console.log('\n\nTODOS OS CASOS:');
  for (const r of resultados) {
    console.log(
      ' ',
      (r.ok ? 'ok  ' : 'FALHA'),
      r.id.padEnd(11),
      String(r.papel).padEnd(16),
      String(r.esperado).padEnd(14),
      String(r.obtido).padEnd(14),
      r.o_que.slice(0, 60),
    );
  }
})()
  .catch((e) => console.log('ERRO GERAL:', e.message))
  .finally(() => p.$disconnect());
