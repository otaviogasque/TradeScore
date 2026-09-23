/**
 * Reconcilia os usuarios locais com a regra de acesso do RH.
 *
 * A troca da fonte de verdade so age NO LOGIN (findOrCreateBySaml): quem nao
 * tentar entrar continua ACTIVE na tabela indefinidamente. E quem ja tem sessao
 * aberta segue usando o sistema ate o token expirar. Este script fecha essa
 * lacuna aplicando a mesma regra de uma vez.
 *
 * A regra vive em resolve-role-rh.ts e NAO e reimplementada aqui — o script
 * importa `resolveAcessoRh` do dist. Se a regra mudar, este script acompanha
 * sozinho; se fosse copiada, divergiria em silencio.
 *
 *   node ./scripts/reconciliar-acesso-rh.js                     simula, nao grava
 *   node ./scripts/reconciliar-acesso-rh.js --somente-acessos   so quem TEM acesso
 *   node ./scripts/reconciliar-acesso-rh.js --executar          tudo
 *
 * Os dois modos de escrita:
 *
 *   --somente-acessos  cria e corrige as contas de quem TEM acesso pelo RH, e
 *                      nao desativa ninguem. Serve para a tela de usuarios ficar
 *                      completa sem antecipar o corte. Reversivel na pratica: so
 *                      acrescenta e corrige.
 *
 *   --executar         tudo, incluindo desativar quem perdeu acesso.
 *
 * Por que criar conta aqui: no fluxo normal a conta so nasce no primeiro login
 * via SSO (findOrCreateBySaml). Quem nunca entrou nao existe na tabela e some da
 * tela de usuarios — em 22/09/2026 eram 5 pessoas, entre elas o CFO, o Gerente
 * Financeiro e tres do time de BI. A linha criada aqui e identica a que o login
 * criaria (passwordHash vazio, papel e setor vindos do RH), e o proprio login
 * depois atualiza a mesma linha.
 *
 * ATENCAO: sem flag nada e gravado. Com flag, grava no banco apontado por
 * DATABASE_URL_SANDBOX no .env — confira o ambiente antes.
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { resolveAcessoRh, resolveDepartmentRh } = require('../dist/src/modules/auth/domain/resolve-role-rh');

const EXECUTAR = process.argv.includes('--executar');
const SOMENTE_ACESSOS = process.argv.includes('--somente-acessos');
const GRAVA = EXECUTAR || SOMENTE_ACESSOS;
const p = new PrismaClient();

const URL_RH = process.env.RH_SUPABASE_URL;
const KEY_RH = process.env.RH_SUPABASE_KEY;

async function rhGet(path) {
  const r = await fetch(`${URL_RH}/rest/v1/${path}`, {
    headers: { apikey: KEY_RH, Authorization: `Bearer ${KEY_RH}` },
  });
  if (!r.ok) throw new Error(`RH ${path} -> ${r.status}`);
  return r.json();
}

/** Todos os colaboradores do RH, ja com area/setor/cargo resolvidos por nome. */
async function carregarRh() {
  const [cols, areas, setores, cargos] = await Promise.all([
    rhGet('colaboradores?select=nome,email,status,area_id,setor_id,cargo_id&limit=1000'),
    rhGet('areas?select=*'),
    rhGet('setores?select=*'),
    rhGet('cargos?select=*'),
  ]);
  const porArea = new Map(areas.map((a) => [a.id, a.nome]));
  const porSetor = new Map(setores.map((s) => [s.id, s.nome]));
  const porCargo = new Map(cargos.map((c) => [c.id, c]));

  const mapa = new Map();
  for (const c of cols) {
    const email = (c.email ?? '').trim().toLowerCase();
    if (!email) continue;
    mapa.set(email, {
      email,
      nome: c.nome,
      status: c.status,
      area: porArea.get(c.area_id) ?? null,
      setor: porSetor.get(c.setor_id) ?? null,
      cargo: porCargo.get(c.cargo_id) ?? null,
    });
  }
  return mapa;
}

(async () => {
  if (!URL_RH || !KEY_RH) throw new Error('RH_SUPABASE_URL/RH_SUPABASE_KEY ausentes no .env');

  const rh = await carregarRh();
  const locais = await p.user.findMany({
    where: { deletedAt: null },
    select: { id: true, email: true, name: true, role: true, status: true, department: true },
  });

  console.log('colaboradores no RH :', rh.size);
  console.log('usuarios locais     :', locais.length);
  console.log(
    'modo                :',
    EXECUTAR ? 'EXECUTANDO tudo (grava, inclui desativacoes)'
      : SOMENTE_ACESSOS ? 'SOMENTE ACESSOS (grava, nao desativa ninguem)'
        : 'simulacao (nao grava)',
  );
  console.log('');

  const mudancas = [];
  const semRegistroNoRh = [];

  for (const u of locais) {
    const email = (u.email ?? '').trim().toLowerCase();
    const colaborador = rh.get(email);

    // Fora do RH: a fonte de verdade nao conhece a pessoa, entao nao ha acesso.
    // Mesma decisao do ramo 'not_found' do findOrCreateBySaml.
    if (!colaborador) {
      if (u.status !== 'INACTIVE') semRegistroNoRh.push(u);
      continue;
    }

    const acesso = resolveAcessoRh(colaborador);
    const dept = resolveDepartmentRh(colaborador);
    const nome = colaborador.nome?.trim() || u.name;

    const diferente =
      u.role !== acesso.role ||
      u.status !== acesso.status ||
      u.department !== dept ||
      u.name !== nome;

    if (diferente) {
      mudancas.push({
        u,
        para: { role: acesso.role, status: acesso.status, department: dept, name: nome },
        origem: `${colaborador.area ?? '-'} / ${colaborador.setor ?? '-'} / ${colaborador.cargo?.titulo ?? '-'}`,
      });
    }
  }

  const perdemAcesso = mudancas.filter((m) => m.u.status === 'ACTIVE' && m.para.status === 'INACTIVE');
  const ganhamAcesso = mudancas.filter((m) => m.u.status !== 'ACTIVE' && m.para.status === 'ACTIVE');
  const trocamPapel = mudancas.filter(
    (m) => m.para.status === 'ACTIVE' && m.u.status === 'ACTIVE' && m.u.role !== m.para.role,
  );

  console.log('─'.repeat(88));
  console.log('PERDEM ACESSO:', perdemAcesso.length);
  console.log('─'.repeat(88));
  for (const m of perdemAcesso) {
    console.log(
      '  ', String(m.u.email).padEnd(32), String(m.u.role).padEnd(9), '->  INACTIVE   ', m.origem,
    );
  }

  console.log('');
  console.log('─'.repeat(88));
  console.log('SEM REGISTRO NO RH (tambem perdem):', semRegistroNoRh.length);
  console.log('─'.repeat(88));
  for (const u of semRegistroNoRh) {
    console.log('  ', String(u.email).padEnd(32), String(u.role).padEnd(9), '->  INACTIVE');
  }

  console.log('');
  console.log('─'.repeat(88));
  console.log('TROCAM DE PAPEL:', trocamPapel.length, '| GANHAM ACESSO:', ganhamAcesso.length);
  console.log('─'.repeat(88));
  for (const m of [...trocamPapel, ...ganhamAcesso]) {
    console.log(
      '  ', String(m.u.email).padEnd(32),
      `${m.u.role}/${m.u.status}`.padEnd(18), '->', `${m.para.role}/${m.para.status}`.padEnd(18), m.origem,
    );
  }

  // Quem esta no RH com acesso mas nao tem usuario local: nasce no primeiro
  // login (findOrCreateBySaml cria), entao o script so avisa.
  const emailsLocais = new Set(locais.map((u) => (u.email ?? '').trim().toLowerCase()));
  const aCriar = [...rh.values()]
    .filter((c) => resolveAcessoRh(c).temAcesso && !emailsLocais.has(c.email));
  console.log('');
  console.log('─'.repeat(88));
  console.log('CONTAS A CRIAR (tem acesso no RH e nunca logaram):', aCriar.length);
  console.log('─'.repeat(88));
  for (const c of aCriar) {
    const a = resolveAcessoRh(c);
    console.log('  ', String(c.email).padEnd(32), String(a.role).padEnd(9), String(resolveDepartmentRh(c) ?? '-').padEnd(12), c.nome);
  }

  console.log('');
  if (!GRAVA) {
    console.log('SIMULACAO — nada foi gravado.');
    console.log(`  --somente-acessos: criaria ${aCriar.length} e corrigiria ` +
      `${mudancas.filter((m) => m.para.status === 'ACTIVE').length} contas, sem desativar ninguem`);
    console.log(`  --executar       : o acima MAIS ${perdemAcesso.length + semRegistroNoRh.length} desativacoes`);
    return;
  }

  let criados = 0;
  for (const c of aCriar) {
    const a = resolveAcessoRh(c);
    await p.user.create({
      data: {
        email: c.email,
        name: c.nome?.trim() || c.email,
        // Mesma linha que o findOrCreateBySaml criaria: o login e por SSO, entao
        // senha vazia nao concede nada — e o proximo login atualiza esta linha.
        passwordHash: '',
        role: a.role,
        status: a.status,
        department: resolveDepartmentRh(c),
      },
    });
    criados++;
  }

  // Em --somente-acessos so passam as mudancas que RESULTAM em acesso; as que
  // desativariam alguem ficam de fora.
  const aplicaveis = EXECUTAR ? mudancas : mudancas.filter((m) => m.para.status === 'ACTIVE');
  let atualizados = 0;
  for (const m of aplicaveis) {
    await p.user.update({ where: { id: m.u.id }, data: m.para });
    atualizados++;
  }

  let desativados = 0;
  if (EXECUTAR) {
    for (const u of semRegistroNoRh) {
      await p.user.update({ where: { id: u.id }, data: { status: 'INACTIVE' } });
      desativados++;
    }
  }

  console.log(`APLICADO — ${criados} contas criadas, ${atualizados} atualizadas` +
    (EXECUTAR ? `, ${desativados} desativadas por nao existirem no RH.` : '. Nenhuma desativacao (--somente-acessos).'));
})()
  .catch((e) => console.log('ERRO:', e.message))
  .finally(() => p.$disconnect());
