/**
 * Semeia o schema isolado `qa_teste` com o mínimo para exercitar os fluxos que
 * GRAVAM: um usuário de cada papel, clientes com título e parcelas em atraso,
 * formas de pagamento e configurações.
 *
 * Existe porque o banco de desenvolvimento é o MESMO da produção — testar
 * criação de negociação, emissão de cobrança ou envio de comprovante ali
 * significaria gravar em dado real. Com o schema separado, o fluxo inteiro
 * pode ser exercitado e descartado.
 *
 * Aponte a API para o schema acrescentando `?schema=qa_teste` na connection
 * string (ver README).
 *
 *   node ./scripts/semear-schema-qa.js
 *   node ./scripts/semear-schema-qa.js --limpar   → apaga tudo do schema
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');

const SCHEMA = 'qa_teste';
const LIMPAR = process.argv.includes('--limpar');

const url = new URL(process.env.DIRECT_URL_SANDBOX);
url.searchParams.set('schema', SCHEMA);
const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });

// Guarda contra o acidente mais caro possível: rodar isto contra o schema de
// produção. Sem o schema no destino, o script aborta.
if (!url.searchParams.get('schema') || url.searchParams.get('schema') === 'public') {
  console.log('ABORTADO: a connection string precisa apontar para um schema de teste, nunca public.');
  process.exit(1);
}

const USUARIOS = [
  { email: 'qa.dev@teste.local', name: 'QA Dev', role: 'DEV', department: 'T&D' },
  { email: 'qa.admin@teste.local', name: 'QA Admin', role: 'ADMIN', department: 'Diretoria' },
  { email: 'qa.gestor@teste.local', name: 'QA Gestor', role: 'MANAGER', department: 'Cobrança' },
  { email: 'qa.operador@teste.local', name: 'QA Operador', role: 'OPERATOR', department: 'Cobrança' },
  { email: 'qa.operador2@teste.local', name: 'QA Operador Dois', role: 'OPERATOR', department: 'Cobrança' },
];

/**
 * Esvazia o schema inteiro com TRUNCATE CASCADE, descobrindo as tabelas pelo
 * catalogo em vez de uma lista escrita a mao.
 *
 * A primeira versao listava as tabelas na ordem inversa das dependencias e
 * engolia o erro de cada DELETE que falhava. Resultado: `users` nunca era
 * apagada (ha tabelas que a referenciam e ficaram fora da lista — commissions,
 * reports, user_role_assignments, discount_approvals) e o seed seguinte
 * quebrava no unique de email, sem dizer por que. TRUNCATE CASCADE resolve as
 * dependencias sozinho e nao depende de eu manter a lista correta.
 *
 * `_prisma_migrations` fica de fora: apagar o historico faria o Prisma querer
 * reaplicar as 32 migrations no proximo deploy.
 */
async function limpar() {
  const tabelas = await p.$queryRawUnsafe(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = '${SCHEMA}' AND tablename <> '_prisma_migrations'`,
  );
  if (tabelas.length === 0) {
    console.log('  schema vazio');
    return;
  }
  const lista = tabelas.map((t) => `"${SCHEMA}"."${t.tablename}"`).join(', ');
  await p.$executeRawUnsafe(`TRUNCATE TABLE ${lista} CASCADE`);
  console.log('  truncadas', tabelas.length, 'tabelas');
}

(async () => {
  console.log('schema alvo:', SCHEMA);

  if (LIMPAR) {
    console.log('\nlimpando...');
    await limpar();
    console.log('pronto.');
    return;
  }

  await limpar();
  console.log('\nsemeando...');

  const usuarios = {};
  for (const u of USUARIOS) {
    const criado = await p.user.create({
      data: { ...u, passwordHash: '', status: 'ACTIVE' },
    });
    usuarios[u.role === 'OPERATOR' && usuarios.OPERATOR ? 'OPERATOR2' : u.role] = criado;
    console.log('  usuario', u.role.padEnd(9), criado.email);
  }

  // Três clientes: um livre (qualquer operador pega), um do operador 1, um do
  // operador 2 — para testar o escopo de carteira de verdade.
  const cenarios = [
    { nome: 'Cliente Livre QA', criadoPor: null },
    { nome: 'Cliente do Operador QA', criadoPor: usuarios.OPERATOR.id },
    { nome: 'Cliente do Operador Dois QA', criadoPor: usuarios.OPERATOR2.id },
  ];

  const clientes = [];
  for (const [i, c] of cenarios.entries()) {
    const cliente = await p.customer.create({
      data: {
        name: c.nome,
        email: `cliente${i + 1}@teste.local`,
        phone: `1199999000${i + 1}`,
        cpfCnpj: `0000000000${i + 1}`,
        createdById: c.criadoPor,
      },
    });

    // Título com 3 parcelas vencidas — material para negociar.
    const titulo = await p.financialTitle.create({
      data: {
        customerId: cliente.id,
        costCenter: 'QA',
        unit: 'Teste',
        paymentMethod: 'boleto',
        totalInstallments: 3,
        totalAmount: 900,
        status: 'OPEN',
        installments: {
          create: [1, 2, 3].map((n) => ({
            sequenceNumber: n,
            dueDate: new Date(2026, 5 + n, 10),
            amount: 300,
            status: 'OVERDUE',
          })),
        },
      },
      include: { installments: true },
    });

    clientes.push({ cliente, titulo });
    console.log('  cliente', cliente.name.padEnd(30), '| titulo com', titulo.installments.length, 'parcelas');
  }

  // Os campos obrigatorios de PaymentMethod sao name, type e method (nao ha
  // `isActive` — o campo e `enabled`, com default true).
  const formas = [
    { name: 'Pix QA', type: 'instantaneo', method: 'pix', isInstantPayment: true, maxInstallments: 1 },
    { name: 'Boleto QA', type: 'bancario', method: 'boleto', maxInstallments: 1 },
    { name: 'Cartao QA', type: 'cartao', method: 'cartao_credito', maxInstallments: 12 },
  ];
  for (const f of formas) await p.paymentMethod.create({ data: f });
  console.log('  ' + formas.length + ' formas de pagamento');

  console.log('\nPRONTO. Para apontar a API:');
  console.log('  DATABASE_URL_SANDBOX=<sua url do pooler>&schema=' + SCHEMA);
  console.log('  DIRECT_URL_SANDBOX=<sua url direta>&schema=' + SCHEMA);
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 4).join(' | ')))
  .finally(() => p.$disconnect());
