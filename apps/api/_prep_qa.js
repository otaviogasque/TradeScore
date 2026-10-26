/**
 * Aplica a migration de indices trigram no schema de teste com a classe de
 * operador QUALIFICADA (extensions.gin_trgm_ops).
 *
 * A migration original usa `gin_trgm_ops` sem qualificar, o que funciona no
 * schema `public` porque o search_path do Supabase inclui `extensions` — mas
 * falha em qualquer outro schema, e o Prisma sobrescreve o search_path com o
 * valor de `?schema=`. Em vez de alterar a migration (que esta aplicada em
 * producao e nao deve mudar), o schema de teste recebe os indices por aqui e a
 * migration e marcada como aplicada..
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');

const SCHEMA = 'qa_teste';

const INDICES = [
  ['customers_name_trgm_idx', 'customers', 'name'],
  ['customers_email_trgm_idx', 'customers', 'email'],
  ['customers_cpf_cnpj_trgm_idx', 'customers', 'cpfCnpj'],
  ['users_name_trgm_idx', 'users', 'name'],
  ['users_email_trgm_idx', 'users', 'email'],
  ['users_department_trgm_idx', 'users', 'department'],
];

(async () => {
  const url = new URL(process.env.DIRECT_URL_SANDBOX);
  url.searchParams.set('schema', SCHEMA);
  const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });

  for (const [nome, tabela, coluna] of INDICES) {
    const existe = await p.$queryRawUnsafe(
      `SELECT 1 FROM pg_indexes WHERE schemaname = '${SCHEMA}' AND indexname = '${nome}'`,
    );
    if (existe.length) {
      console.log('  ja existe:', nome);
      continue;
    }
    // A tabela pode ainda nao existir se a migration parou antes dela.
    const temTabela = await p.$queryRawUnsafe(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = '${SCHEMA}' AND table_name = '${tabela}'`,
    );
    if (!temTabela.length) {
      console.log('  tabela ausente (migration ainda nao chegou nela):', tabela);
      continue;
    }
    await p.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "${nome}" ON "${SCHEMA}"."${tabela}" USING GIN ("${coluna}" extensions.gin_trgm_ops)`,
    );
    console.log('  criado:', nome);
  }
  await p.$disconnect();
})().catch((e) => {
  console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | '));
  process.exit(1);
});
