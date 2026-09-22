/**
 * Sobe a API apontada para o schema isolado `qa_teste`, na porta 3002.
 *
 * Duas adaptações que o ambiente exige, e que valem explicação:
 *
 * 1. `?schema=qa_teste` nas duas connection strings — é o que separa o dado de
 *    teste do de produção, que compartilham o mesmo servidor Postgres.
 *
 * 2. Duplica as credenciais de gateway com o sufixo `_SANDBOX`. Esta branch
 *    (dev) lê `ASAAS_API_KEY_SANDBOX`, `CIELO_*_SANDBOX`, `PAYPAL_*_SANDBOX` e
 *    `CHECKOUT_LINK_SECRET_SANDBOX`, mas o `.env` local guarda os nomes SEM
 *    sufixo — então, sem isso, todo teste de cobrança e de link de checkout
 *    morre com "não configurado" antes de exercitar regra nenhuma. A
 *    duplicação acontece só neste processo; o `.env` não é tocado.
 *
 *   node ./scripts/subir-api-qa.js
 */
require('dotenv/config');
const { spawn } = require('node:child_process');
const path = require('node:path');

const SCHEMA = 'qa_teste';
const PORTA = process.env.PORTA_QA ?? '3002';

function comSchema(nome) {
  const valor = process.env[nome];
  if (!valor) throw new Error(nome + ' ausente no .env');
  const u = new URL(valor);
  u.searchParams.set('schema', SCHEMA);
  return u.toString();
}

// nome lido pelo codigo desta branch  ->  nome presente no .env local
const ALIASES = {
  ASAAS_API_KEY_SANDBOX: 'ASAAS_API_KEY',
  ASAAS_BASE_URL_SANDBOX: 'ASAAS_BASE_URL',
  ASAAS_WEBHOOK_TOKEN_SANDBOX: 'ASAAS_WEBHOOK_TOKEN',
  CIELO_MERCHANT_ID_SANDBOX: 'CIELO_MERCHANT_ID',
  CIELO_MERCHANT_KEY_SANDBOX: 'CIELO_MERCHANT_KEY',
  CIELO_BASE_URL_SANDBOX: 'CIELO_BASE_URL',
  PAYPAL_CLIENT_ID_SANDBOX: 'PAYPAL_CLIENT_ID',
  PAYPAL_CLIENT_SECRET_SANDBOX: 'PAYPAL_CLIENT_SECRET',
  PAYPAL_BASE_URL_SANDBOX: 'PAYPAL_BASE_URL',
  PAYPAL_WEBHOOK_ID_SANDBOX: 'PAYPAL_WEBHOOK_ID',
  CHECKOUT_LINK_SECRET_SANDBOX: 'CHECKOUT_LINK_SECRET',
  CHECKOUT_PUBLIC_URL_SANDBOX: 'CHECKOUT_PUBLIC_URL',
  FRONTEND_URL_SANDBOX: 'FRONTEND_URL',
};

const env = { ...process.env, PORT: PORTA, NODE_ENV: 'development' };
// As DUAS apontam para a conexao DIRETA (5432), nao para o pooler (6543).
//
// Medido em 22/09/2026: o pooler e compartilhado com producao e trabalha em
// modo transacao, entao o `search_path` que o Prisma define ao conectar
// (`qa_teste`, por causa do ?schema) sobrevive na conexao do servidor e vaza
// para o proximo cliente. Consultas do Prisma se salvam porque qualificam o
// schema, mas SQL cru resolve pelo search_path — e a trava de concorrencia de
// negociacoes (`FROM installments ... FOR UPDATE`) e SQL cru. Contaminado, ele
// travaria linhas do schema de teste, a revalidacao veria uma lista vazia e
// duas negociacoes poderiam cobrir a mesma parcela sem ninguem perceber.
//
// Pela conexao direta cada processo tem a propria sessao e nao ha o que vazar.
env.DATABASE_URL_SANDBOX = comSchema('DIRECT_URL_SANDBOX');
env.DIRECT_URL_SANDBOX = comSchema('DIRECT_URL_SANDBOX');

const faltando = [];
for (const [alvo, origem] of Object.entries(ALIASES)) {
  if (env[alvo]) continue;
  if (process.env[origem]) env[alvo] = process.env[origem];
  else faltando.push(alvo + ' (nem ' + origem + ' existe no .env)');
}

// Segredos que sao apenas valores compartilhados — nao credencial de terceiro
// — podem ser gerados aqui: o token do link de checkout e HMAC, e o token do
// webhook da Asaas e uma string que ela devolve no header. Qualquer valor
// aleatorio exercita o fluxo inteiro, inclusive os casos de token errado, que
// e justamente o que interessa testar.
const { randomBytes } = require('node:crypto');
for (const nome of ['CHECKOUT_LINK_SECRET_SANDBOX', 'ASAAS_WEBHOOK_TOKEN_SANDBOX']) {
  if (!env[nome]) {
    env[nome] = randomBytes(32).toString('hex');
    console.log(nome + ' gerado só para este processo');
  }
}
// Exposto para a bateria de testes montar requisicoes assinadas sem precisar
// ler o processo: gravado em arquivo dentro do diretorio temporario.
require('node:fs').writeFileSync(
  require('node:path').join(require('node:os').tmpdir(), 'qa-segredos.json'),
  JSON.stringify({
    ASAAS_WEBHOOK_TOKEN: env.ASAAS_WEBHOOK_TOKEN_SANDBOX,
    CHECKOUT_LINK_SECRET: env.CHECKOUT_LINK_SECRET_SANDBOX,
  }),
);

console.log('schema :', SCHEMA);
console.log('porta  :', PORTA);
if (faltando.length) {
  console.log('sem credencial (os testes desses gateways vao falhar por configuracao):');
  faltando.forEach((f) => console.log('   -', f));
}
console.log('');

const filho = spawn(process.execPath, [path.join(__dirname, '..', 'dist', 'src', 'main.js')], {
  env,
  stdio: 'inherit',
});
filho.on('exit', (c) => process.exit(c ?? 0));
