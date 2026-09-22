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
 *   node ./scripts/reconciliar-acesso-rh.js              simula, nao grava nada
 *   node ./scripts/reconciliar-acesso-rh.js --executar   aplica
 *
 * ATENCAO: sem --executar nada e gravado. Com --executar, grava no banco
 * apontado por DATABASE_URL_SANDBOX no .env — confira o ambiente antes.
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { resolveAcessoRh, resolveDepartmentRh } = require('../dist/src/modules/auth/domain/resolve-role-rh');

const EXECUTAR = process.argv.includes('--executar');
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
  console.log('modo                :', EXECUTAR ? 'EXECUTANDO (grava)' : 'simulacao (nao grava)');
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
  const aNascer = [...rh.values()]
    .filter((c) => resolveAcessoRh(c).temAcesso && !emailsLocais.has(c.email));
  console.log('');
  console.log('no RH com acesso, sem usuario local (nascem no 1o login):', aNascer.length);
  for (const c of aNascer) console.log('  ', String(c.email).padEnd(32), c.nome);

  console.log('');
  const totalAfetado = mudancas.length + semRegistroNoRh.length;
  if (!EXECUTAR) {
    console.log(`SIMULACAO — ${totalAfetado} usuarios seriam alterados. Nada foi gravado.`);
    console.log('Para aplicar: node ./scripts/reconciliar-acesso-rh.js --executar');
    return;
  }

  let gravados = 0;
  for (const m of mudancas) {
    await p.user.update({ where: { id: m.u.id }, data: m.para });
    gravados++;
  }
  for (const u of semRegistroNoRh) {
    await p.user.update({ where: { id: u.id }, data: { status: 'INACTIVE' } });
    gravados++;
  }
  console.log(`APLICADO — ${gravados} usuarios atualizados.`);
})()
  .catch((e) => console.log('ERRO:', e.message))
  .finally(() => p.$disconnect());
