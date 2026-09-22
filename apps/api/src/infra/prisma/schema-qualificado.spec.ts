import { schemaDoPrisma, tabela } from './schema-qualificado';

/**
 * Regressao de 22/09/2026. A consulta de estatisticas do dashboard, rodando
 * contra producao, devolveu os 8 clientes do schema de teste: o pooler do
 * Supabase trabalha em modo transacao e o `search_path` de uma conexao vazou
 * para a seguinte. O mesmo vale para a trava de concorrencia de negociacoes,
 * que e SQL cru e decide se duas negociacoes podem cobrir a mesma parcela.
 */
describe('schemaDoPrisma', () => {
  const original = process.env.DATABASE_URL_SANDBOX;
  const outro = process.env.DATABASE_URL;

  afterEach(() => {
    process.env.DATABASE_URL_SANDBOX = original;
    process.env.DATABASE_URL = outro;
  });

  const comUrl = (url?: string) => {
    if (url === undefined) delete process.env.DATABASE_URL_SANDBOX;
    else process.env.DATABASE_URL_SANDBOX = url;
    delete process.env.DATABASE_URL;
  };

  it('le o schema do parametro da connection string', () => {
    comUrl('postgresql://u:p@host:5432/postgres?schema=qa_teste');
    expect(schemaDoPrisma()).toBe('qa_teste');
  });

  it('cai em public quando nao ha parametro de schema', () => {
    comUrl('postgresql://u:p@host:6543/postgres?pgbouncer=true&connection_limit=5');
    expect(schemaDoPrisma()).toBe('public');
  });

  it('cai em public quando a connection string esta ausente', () => {
    comUrl(undefined);
    expect(schemaDoPrisma()).toBe('public');
  });

  it('cai em public quando a connection string e invalida', () => {
    comUrl('nao-e-uma-url');
    expect(schemaDoPrisma()).toBe('public');
  });

  it('usa DATABASE_URL quando a variavel com sufixo nao existe (branch main)', () => {
    delete process.env.DATABASE_URL_SANDBOX;
    process.env.DATABASE_URL = 'postgresql://u:p@host:5432/postgres?schema=outro';
    expect(schemaDoPrisma()).toBe('outro');
  });

  // O valor vira identificador na consulta e nao da para parametrizar.
  it.each([
    'public; DROP TABLE users',
    'com espaco',
    'com"aspas',
    '1comeca_com_numero',
  ])('recusa nome de schema suspeito: %s', (nome) => {
    comUrl(`postgresql://u:p@host:5432/postgres?schema=${encodeURIComponent(nome)}`);
    expect(() => schemaDoPrisma()).toThrow(/inválido/i);
  });
});

describe('tabela', () => {
  const original = process.env.DATABASE_URL_SANDBOX;
  afterEach(() => { process.env.DATABASE_URL_SANDBOX = original; });

  it('qualifica a tabela com o schema, entre aspas', () => {
    process.env.DATABASE_URL_SANDBOX = 'postgresql://u:p@host:5432/postgres?schema=qa_teste';
    expect(tabela('installments').sql).toBe('"qa_teste".installments');
  });

  it('qualifica com public por padrao', () => {
    process.env.DATABASE_URL_SANDBOX = 'postgresql://u:p@host:5432/postgres';
    expect(tabela('installments').sql).toBe('"public".installments');
  });
});
