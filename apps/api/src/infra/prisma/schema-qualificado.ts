import { Prisma } from '@prisma/client';

/**
 * Qualifica tabelas em SQL cru com o schema que o Prisma está usando.
 *
 * Por que é obrigatório: o pooler do Supabase trabalha em modo transação, então
 * o `search_path` definido por uma conexão sobrevive na conexão do servidor e
 * vaza para o próximo cliente. As consultas geradas pelo Prisma escapam porque
 * ele já qualifica o schema; SQL cru resolve pelo `search_path` e não escapa.
 *
 * Isso não é hipótese. Medido em 22/09/2026: a consulta de estatísticas do
 * dashboard, rodando contra produção, devolveu os 8 clientes do schema de teste
 * porque a API de QA tinha passado pelo mesmo pooler momentos antes.
 *
 * O nome sai do `?schema=` da própria connection string, então acompanha
 * produção (sem parâmetro, `public`) e a API de QA (`qa_teste`) sem configuração
 * extra.
 *
 * CONTRATO: o nome vem da VARIÁVEL DE AMBIENTE, que é a mesma que o
 * `schema.prisma` lê — na aplicação as duas não têm como divergir. Mas um script
 * que crie um PrismaClient com `datasources.db.url` apontando para outro schema
 * SEM ajustar a env faz a consulta procurar no schema errado e voltar vazia.
 * Foi o que aconteceu num teste em 22/09/2026. Quem sobrescreve a URL do cliente
 * precisa sobrescrever a env junto — é o que `scripts/subir-api-qa.js` faz.
 */
export function schemaDoPrisma(): string {
  const url = process.env.DATABASE_URL_SANDBOX ?? process.env.DATABASE_URL ?? '';
  let nome = 'public';
  try {
    nome = new URL(url).searchParams.get('schema') || 'public';
  } catch {
    // Connection string ausente ou malformada: `public` é o padrão do Postgres
    // e o mesmo que o Prisma assumiria.
  }
  // O valor vem de env, mas vira identificador na consulta e não dá para
  // parametrizar — recusa qualquer coisa fora de um nome simples.
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(nome)) {
    throw new Error(`Nome de schema inválido na connection string: ${nome}`);
  }
  return nome;
}

/**
 * Tabela pronta para interpolar num template `Prisma.sql`:
 *
 *     const installments = tabela('installments');
 *     Prisma.sql`SELECT id FROM ${installments} WHERE ...`
 */
export function tabela(nome: string): Prisma.Sql {
  return Prisma.raw(`"${schemaDoPrisma()}".${nome}`);
}
