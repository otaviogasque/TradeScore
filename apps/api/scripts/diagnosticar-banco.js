// Diagnóstico: sessões ativas e bloqueios no Postgres. A limpeza para antes de
// excluir, o que é sintoma de DELETE esperando lock de linha — provavelmente
// deixado por uma transação da carga abortada.
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

(async () => {
  const sessoes = await p.$queryRawUnsafe(`
    SELECT pid, state, wait_event_type, wait_event,
           age(now(), xact_start)::text AS idade_transacao,
           left(coalesce(query, ''), 90) AS consulta
    FROM pg_stat_activity
    WHERE datname = current_database() AND pid <> pg_backend_pid()
    ORDER BY xact_start NULLS LAST`);
  console.log('SESSOES (' + sessoes.length + '):');
  for (const s of sessoes) {
    console.log(
      '  pid=' + s.pid,
      '|', String(s.state ?? '-').padEnd(20),
      '|', String(s.wait_event_type ?? '-') + '/' + String(s.wait_event ?? '-'),
      '| xact:', s.idade_transacao ?? '-',
    );
    if (s.consulta) console.log('      ', s.consulta.replace(/\s+/g, ' '));
  }

  const bloqueios = await p.$queryRawUnsafe(`
    SELECT COUNT(*)::int AS n FROM pg_locks WHERE NOT granted`);
  console.log();
  console.log('locks NAO concedidos (alguem esperando):', bloqueios[0].n);

  const presas = await p.$queryRawUnsafe(`
    SELECT COUNT(*)::int AS n FROM pg_stat_activity
    WHERE datname = current_database() AND state = 'idle in transaction'`);
  console.log('sessoes "idle in transaction" (transacao aberta e parada):', presas[0].n);
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
