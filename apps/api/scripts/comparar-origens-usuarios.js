/**
 * Compara as duas fontes de verdade de usuário — TradeSpot (atual) e RH (nova)
 * — contra a tabela local do TradeScore, ANTES de trocar a origem.
 *
 * Existe porque a troca é seca: quem não estiver no RH é desativado no próximo
 * login. Sem medir antes, descobre-se no primeiro login — e se acontecer com
 * todos os ADMIN/DEV ao mesmo tempo, ninguém consegue reverter pela interface.
 *
 * Só leitura. Não altera nada, em nenhuma das três bases.
 *
 *   node ./scripts/comparar-origens-usuarios.js
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');

const p = new PrismaClient();

async function supabase(url, key, path) {
  const r = await fetch(url + '/rest/v1/' + path, {
    headers: { apikey: key, Authorization: 'Bearer ' + key },
  });
  if (!r.ok) throw new Error(path + ' -> ' + r.status + ' ' + (await r.text()).slice(0, 160));
  return r.json();
}

// Espelha resolveRole/resolveStatus de src/scripts/resolve-role.ts, mas lendo os
// campos do RH. É uma PROPOSTA — o mapeamento definitivo depende de decisão.
const CEO_EMAIL = 'pipo@tradestars.com.br';

function papelPropostoRH(email, cargo, setor) {
  if (email === CEO_EMAIL) return 'ADMIN';
  // Sem setor TEI no RH: o equivalente mais próximo é o cargo mencionar TEI.
  if ((cargo?.titulo ?? '').toUpperCase().includes('TEI')) return 'DEV';
  const nivel = cargo?.nivel_hierarquico;
  // Hierarquia do RH: 1 = diretoria/C-level, 2 = gerência, 3 = coordenação,
  // 4 = supervisão, 0 = individual. Gestão (1..4) vira MANAGER.
  if (nivel !== null && nivel !== undefined && nivel >= 1 && nivel <= 4) return 'MANAGER';
  return 'OPERATOR';
}

(async () => {
  const locais = await p.user.findMany({
    where: { deletedAt: null },
    select: { email: true, name: true, role: true, status: true, department: true },
  });

  const rhUrl = process.env.RH_SUPABASE_URL;
  const rhKey = process.env.RH_SUPABASE_KEY;
  const [colab, cargos, setores] = await Promise.all([
    supabase(rhUrl, rhKey, 'colaboradores?select=email,nome,status,cargo_id,setor_id&limit=2000'),
    supabase(rhUrl, rhKey, 'cargos?select=id,titulo,nivel_hierarquico'),
    supabase(rhUrl, rhKey, 'setores?select=id,nome'),
  ]);
  const cargoPorId = new Map(cargos.map((c) => [c.id, c]));
  const setorPorId = new Map(setores.map((s) => [s.id, s.nome]));
  const rhPorEmail = new Map(colab.map((c) => [String(c.email ?? '').toLowerCase(), c]));

  const spotUrl = process.env.SOURCE_SUPABASE_URL;
  const spotKey = process.env.SOURCE_SUPABASE_KEY;
  let spotPorEmail = new Map();
  try {
    const spot = await supabase(spotUrl, spotKey, 'user?select=email,name,sector,role&limit=2000');
    spotPorEmail = new Map(spot.map((u) => [String(u.email ?? '').toLowerCase(), u]));
  } catch (e) {
    console.log('AVISO: nao consegui ler o Spot (' + e.message.slice(0, 60) + ')');
  }

  console.log('usuarios locais (TradeScore):', locais.length);
  console.log('colaboradores no RH         :', colab.length);
  console.log('usuarios no Spot            :', spotPorEmail.size);
  console.log();

  const casam = [];
  const soLocal = [];
  const mudamPapel = [];

  for (const u of locais) {
    const email = u.email.toLowerCase();
    const rh = rhPorEmail.get(email);
    if (!rh) {
      soLocal.push(u);
      continue;
    }
    const cargo = cargoPorId.get(rh.cargo_id);
    const setor = setorPorId.get(rh.setor_id) ?? null;
    const proposto = papelPropostoRH(email, cargo, setor);
    casam.push({ u, rh, cargo, setor, proposto });
    if (proposto !== u.role) mudamPapel.push({ u, cargo, setor, proposto });
  }

  const soRH = colab.filter((c) => {
    const e = String(c.email ?? '').toLowerCase();
    return e && !locais.some((u) => u.email.toLowerCase() === e);
  });

  console.log('RESULTADO DA TROCA SECA');
  console.log('  casam com o RH (seguem ativos)      :', casam.length);
  console.log('  so existem no TradeScore            :', soLocal.length, '<- SERIAM DESATIVADOS');
  console.log('  so existem no RH (entrariam ao logar):', soRH.length);
  console.log('  mudariam de papel                   :', mudamPapel.length);

  const admins = soLocal.filter((u) => u.role === 'ADMIN' || u.role === 'DEV');
  if (admins.length) {
    console.log('\n!!! ADMIN/DEV que seriam DESATIVADOS (' + admins.length + '):');
    admins.forEach((u) => console.log('   ', u.role.padEnd(8), u.email, '|', u.department ?? '-'));
  }

  if (mudamPapel.length) {
    console.log('\nMudancas de papel (local -> proposto pelo RH):');
    for (const m of mudamPapel.slice(0, 40)) {
      console.log(
        '   ',
        m.u.role.padEnd(9),
        '->',
        m.proposto.padEnd(9),
        '|',
        m.u.email.padEnd(34),
        '|',
        String(m.cargo?.titulo ?? '(sem cargo)').slice(0, 34).padEnd(34),
        '| nivel',
        m.cargo?.nivel_hierarquico ?? '-',
        '|',
        m.setor ?? '-',
      );
    }
    if (mudamPapel.length > 40) console.log('    ... e mais', mudamPapel.length - 40);
  }

  const perdemDev = mudamPapel.filter((m) => (m.u.role === 'DEV' || m.u.role === 'ADMIN') && m.proposto !== m.u.role);
  if (perdemDev.length) {
    console.log('\n!!! perderiam ADMIN/DEV por mudanca de papel (' + perdemDev.length + '):');
    perdemDev.forEach((m) => console.log('   ', m.u.email, m.u.role, '->', m.proposto, '|', m.cargo?.titulo ?? '-'));
  }
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
