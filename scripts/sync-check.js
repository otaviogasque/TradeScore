#!/usr/bin/env node
// Roda "git fetch" e mostra se a branch atual (e a main) divergiram do
// remoto — pra rodar antes de começar a trabalhar quando duas pessoas
// mexem no mesmo repositório. Uso: npm run sync

const { execSync } = require('child_process');

function run(cmd) {
  return execSync(cmd, { encoding: 'utf8' }).trim();
}

function commitsBetween(from, to) {
  try {
    const out = run(`git log --oneline ${from}..${to}`);
    return out ? out.split('\n') : [];
  } catch {
    return null; // ref não existe (ex.: branch sem remoto configurado)
  }
}

function report(label, localRef, remoteRef) {
  const ahead = commitsBetween(remoteRef, localRef); // local tem, remoto não
  const behind = commitsBetween(localRef, remoteRef); // remoto tem, local não

  if (ahead === null || behind === null) {
    console.log(`\n${label}: sem tracking remoto (${remoteRef} não existe) — pulei.`);
    return;
  }

  if (ahead.length === 0 && behind.length === 0) {
    console.log(`\n${label}: em dia com ${remoteRef}. ✅`);
    return;
  }

  if (behind.length > 0 && ahead.length === 0) {
    console.log(`\n${label}: ${behind.length} commit(s) novo(s) no remoto que você ainda não tem:`);
    behind.forEach((l) => console.log(`  ${l}`));
    console.log(`  -> pode dar fast-forward: git pull`);
  } else if (ahead.length > 0 && behind.length === 0) {
    console.log(`\n${label}: você tem ${ahead.length} commit(s) que o remoto ainda não tem.`);
    console.log(`  -> se quiser publicar: git push`);
  } else {
    console.log(`\n${label}: DIVERGIU — ${ahead.length} commit(s) só seu(s), ${behind.length} commit(s) só do remoto.`);
    console.log(`  Local que o remoto não tem:`);
    ahead.forEach((l) => console.log(`  ${l}`));
    console.log(`  Remoto que o local não tem:`);
    behind.forEach((l) => console.log(`  ${l}`));
    console.log(`  -> não dá fast-forward. Peça pra resolver o merge com cuidado (não force push, não descarte nenhum lado).`);
  }
}

console.log('Buscando atualizações do remoto (git fetch origin)...');
run('git fetch origin');

const currentBranch = run('git rev-parse --abbrev-ref HEAD');
report(`Branch atual (${currentBranch})`, currentBranch, `origin/${currentBranch}`);

if (currentBranch !== 'main') {
  report('main', 'main', 'origin/main');
}

console.log('\nLembrete: o banco (Supabase) é compartilhado — antes de rodar "prisma migrate dev",');
console.log('rode "npx prisma migrate status" pra ver se alguém já aplicou migration nova por lá.');
