/**
 * Emite uma sessao local valida para um usuario do schema `qa_teste`, para
 * navegar na interface sem passar pelo SAML (que exige o popup do Firebase e
 * uma conta real do dominio).
 *
 * NAO existe bypass no codigo da API. O caminho e o mesmo do login de verdade:
 * este script assina um refresh token com JWT_REFRESH_SECRET e grava o hash
 * dele em users.refreshTokenHash — exatamente o que o SamlAuthUseCase faz
 * depois de validar o SSO. Quem troca esse token pelos cookies httpOnly e o
 * proprio POST /auth/refresh, com todas as suas verificacoes.
 *
 * Os cookies sao httpOnly de proposito, entao nao da para grava-los pelo
 * console: por isso o snippet abaixo chama /auth/refresh e deixa a API
 * responder com Set-Cookie.
 *
 *   node ./scripts/entrar-como.js operador
 *   node ./scripts/entrar-como.js gestor
 *
 * Papeis: operador, operador2, gestor, admin, dev
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');

const SCHEMA = 'qa_teste';
const EMAILS = {
  operador: 'qa.operador@teste.local',
  operador2: 'qa.operador2@teste.local',
  gestor: 'qa.gestor@teste.local',
  admin: 'qa.admin@teste.local',
  dev: 'qa.dev@teste.local',
};

// O dev server do Next roda em 6767 (ver package.json do apps/web), nao em 3000.
const PORTA_WEB = process.env.PORTA_WEB ?? '6767';

const apelido = (process.argv[2] ?? 'operador').toLowerCase();
const email = EMAILS[apelido];
if (!email) {
  console.log('Papel desconhecido:', apelido);
  console.log('Use um destes:', Object.keys(EMAILS).join(', '));
  process.exit(1);
}

const url = new URL(process.env.DIRECT_URL_SANDBOX);
url.searchParams.set('schema', SCHEMA);
const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });

(async () => {
  if (!process.env.JWT_REFRESH_SECRET) throw new Error('JWT_REFRESH_SECRET ausente no .env');

  const user = await p.user.findFirst({
    where: { email },
    select: { id: true, name: true, email: true, role: true, status: true, customPermissions: true },
  });
  if (!user) throw new Error(`Usuario ${email} nao existe no schema ${SCHEMA}. Rode semear-schema-qa.js.`);

  const payload = { sub: user.id, email: user.email, role: user.role };
  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
  await p.user.update({
    where: { id: user.id },
    data: { refreshTokenHash: createHash('sha256').update(refreshToken).digest('hex') },
  });

  // O front guarda o usuario aqui e monta o menu a partir do `role`; sem isso a
  // tela redireciona para /login mesmo com o cookie valido.
  const currentUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    customPermissions: user.customPermissions ?? null,
  };

  const snippet =
    `await fetch('/api/auth/refresh',{method:'POST',headers:{'Content-Type':'application/json'},` +
    `credentials:'include',body:JSON.stringify({refreshToken:'${refreshToken}'})})` +
    `.then(r=>{if(!r.ok)throw new Error('refresh falhou: '+r.status);` +
    `localStorage.setItem('currentUser',JSON.stringify(${JSON.stringify(currentUser)}));` +
    `location.href='/dashboard';});`;

  console.log('');
  console.log('='.repeat(78));
  console.log(`  entrar como ${apelido.toUpperCase()}  —  ${user.name} (${user.role})`);
  console.log('='.repeat(78));
  console.log('');
  console.log(`1. abra  http://localhost:${PORTA_WEB}/login`);
  console.log('2. abra o console do navegador (F12 > Console)');
  console.log('3. cole a linha abaixo e de Enter:');
  console.log('');
  console.log(snippet);
  console.log('');
  console.log('A pagina recarrega ja logada. Para trocar de papel, rode este');
  console.log('script de novo com outro nome e cole o novo snippet.');
  console.log('');
})()
  .catch((e) => console.log('ERRO:', e.message))
  .finally(() => p.$disconnect());
