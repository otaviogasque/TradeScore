/**
 * Testa a interface como OPERADOR, montando a sessao sem passar pelo SAML:
 * assina um JWT com o JWT_SECRET local, injeta como cookie access_token e
 * grava o currentUser no localStorage — exatamente o que o app espera depois
 * de um login real (ver AuthContext + storage.ts).
 *
 * Nao executa nenhuma acao que grave: so navega, le e tira print.
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');
const { chromium } = require('playwright');
const path = require('node:path');

const BASE = 'http://localhost:3000';
const SAIDA = process.argv[2] || '.';
const p = new PrismaClient();

const achados = [];
function anota(id, o_que, esperado, obtido, ok) {
  achados.push({ id, o_que, esperado, obtido, ok });
}

(async () => {
  const op = await p.user.findFirst({
    where: { email: 'ld21@tradestars.com.br' },
    select: { id: true, email: true, name: true, role: true },
  });
  const token = jwt.sign({ sub: op.id, email: op.email, role: op.role }, process.env.JWT_SECRET, {
    expiresIn: '2h',
  });

  // O front guarda o papel em minusculo (ROLE_MAP no saml-auth.use-case).
  const currentUser = {
    id: op.id,
    name: op.name,
    email: op.email,
    role: 'operador',
  };

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([
    { name: 'access_token', value: token, domain: 'localhost', path: '/', httpOnly: true },
  ]);
  await ctx.addInitScript(
    (u) => localStorage.setItem('currentUser', JSON.stringify(u)),
    currentUser,
  );
  const page = await ctx.newPage();

  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text().slice(0, 140)); });
  page.on('pageerror', (e) => erros.push('pageerror: ' + String(e.message).slice(0, 140)));

  // ─── dashboard ───────────────────────────────────────────────────────────
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(SAIDA, 'operador-dashboard.png'), fullPage: false });

  const menu = await page.locator('nav, aside, [class*="sidebar"]').first().innerText().catch(() => '');
  const itensMenu = menu.split('\n').map((s) => s.trim()).filter(Boolean);
  console.log('ITENS DO MENU VISTOS PELO OPERADOR:');
  itensMenu.forEach((i) => console.log('   -', i));

  const proibidos = ['Usuários', 'Auditoria', 'Configurações', 'Formas de Pagamento', 'Campanhas', 'Comprovantes'];
  for (const item of proibidos) {
    const presente = itensMenu.some((i) => i.includes(item));
    anota('UI-MENU-' + item, 'item "' + item + '" no menu', 'ausente', presente ? 'PRESENTE' : 'ausente', !presente);
  }
  for (const item of ['Dashboard', 'Inadimplentes', 'Gestão de Negociações', 'Pagamentos', 'Comissões']) {
    const presente = itensMenu.some((i) => i.includes(item));
    anota('UI-MENU-' + item, 'item "' + item + '" no menu', 'presente', presente ? 'presente' : 'AUSENTE', presente);
  }

  // filtro por usuario: deve estar travado no proprio nome
  const textoFiltro = await page.locator('text=Filtrar por Usuário').first().isVisible().catch(() => false);
  const temTodosUsuarios = await page.locator('text=Todos os Usuários').first().isVisible().catch(() => false);
  const temProprioNome = await page.getByText(op.name.split(' ')[0], { exact: false }).first().isVisible().catch(() => false);
  anota('UI-FILTRO-1', 'filtro por usuario visivel', 'visivel', textoFiltro ? 'visivel' : 'ausente', textoFiltro);
  anota('UI-FILTRO-2', 'filtro mostra "Todos os Usuarios"', 'nao', temTodosUsuarios ? 'MOSTRA' : 'nao', !temTodosUsuarios);
  anota('UI-FILTRO-3', 'filtro mostra o proprio nome', 'sim', temProprioNome ? 'sim' : 'NAO', temProprioNome);

  const corpoDash = await page.locator('body').innerText();
  const zeros = (corpoDash.match(/R\$ 0,00/g) || []).length;
  anota('UI-DASH-1', 'KPIs zerados no dashboard', '0 ocorrencias', zeros + ' ocorrencias de R$ 0,00', zeros === 0);

  // ─── rotas proibidas acessadas pela URL ──────────────────────────────────
  for (const [id, rota] of [
    ['UI-ROTA-users', '/users'],
    ['UI-ROTA-audit', '/audit'],
    ['UI-ROTA-settings', '/settings'],
    ['UI-ROTA-payment-methods', '/payment-methods'],
    ['UI-ROTA-campaigns', '/campaigns'],
    ['UI-ROTA-receipts', '/receipts'],
  ]) {
    await page.goto(BASE + rota, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const urlFinal = new URL(page.url()).pathname;
    const corpo = await page.locator('body').innerText().catch(() => '');
    const bloqueado = urlFinal !== rota || /não autorizado|sem permiss|acesso negado/i.test(corpo);
    anota(id, 'operador abre ' + rota + ' pela URL', 'bloqueado ou vazio', bloqueado ? 'bloqueado (' + urlFinal + ')' : 'ABRIU a tela', bloqueado);
    if (!bloqueado) {
      await page.screenshot({ path: path.join(SAIDA, 'operador-abriu' + rota.replace(/\//g, '-') + '.png') });
    }
  }

  // ─── telas do fluxo normal ───────────────────────────────────────────────
  for (const [id, rota, nome] of [
    ['UI-TELA-customers', '/customers', 'Inadimplentes'],
    ['UI-TELA-negotiations', '/negotiations', 'Negociacoes'],
    ['UI-TELA-payments', '/payments', 'Pagamentos'],
    ['UI-TELA-commissions', '/commissions', 'Comissoes'],
  ]) {
    await page.goto(BASE + rota, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const corpo = await page.locator('body').innerText().catch(() => '');
    const vazia = /nenhum|não há|sem resultado|vazio/i.test(corpo) && corpo.length < 1200;
    anota(id, nome + ' carrega com dado', 'com conteudo', vazia ? 'VAZIA' : 'com conteudo (' + corpo.length + ' chars)', !vazia);
    await page.screenshot({ path: path.join(SAIDA, 'operador' + rota.replace(/\//g, '-') + '.png') });
  }

  await browser.close();

  // ─── relatorio ──────────────────────────────────────────────────────────
  console.log('\n' + '='.repeat(92));
  const falhas = achados.filter((a) => !a.ok);
  console.log('UI:', achados.length - falhas.length, 'de', achados.length, 'como esperado |', falhas.length, 'divergencias');
  console.log('='.repeat(92));
  for (const a of achados) {
    console.log(' ', (a.ok ? 'ok  ' : 'FALHA'), a.id.padEnd(26), String(a.esperado).padEnd(20), '|', a.obtido);
  }
  if (erros.length) {
    console.log('\nERROS NO CONSOLE DO NAVEGADOR (' + erros.length + '):');
    [...new Set(erros)].slice(0, 12).forEach((e) => console.log('   -', e));
  }
  console.log('\nprints em', SAIDA);
})()
  .catch((e) => console.log('ERRO GERAL:', e.message))
  .finally(() => p.$disconnect());
