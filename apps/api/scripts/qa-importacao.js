/**
 * Testa POST /customers/import contra o schema isolado (porta 3002).
 *
 * A importacao e o caminho por onde o dado de cliente entra a mao, e onde o
 * risco de encoding e de validacao e maior — foi num export que o reparo de
 * mojibake do financial-sync corrompia 89 mil nomes. Aqui os casos cobrem
 * acentuacao, cabecalho deslocado, linha vazia, duplicata, arquivo invalido e
 * limite de tamanho.
 *
 *   node ./scripts/subir-api-qa.js       (num terminal)
 *   node ./scripts/qa-importacao.js      (noutro)
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');
const XLSX = require('xlsx');

const BASE = 'http://localhost:3002/api';
const SCHEMA = 'qa_teste';

const url = new URL(process.env.DIRECT_URL_SANDBOX);
url.searchParams.set('schema', SCHEMA);
const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });

const casos = [];
const reg = (id, oque, esperado, obtido, ok, detalhe) =>
  casos.push({ id, oque, esperado, obtido, ok, detalhe: detalhe ?? '' });

/**
 * Gera CPF com digito verificador valido. A primeira versao deste teste usava
 * 11111111111 e afins, e a importacao rejeitava TODAS as linhas com
 * "CPF/CNPJ invalido" — os casos seguintes mediam um banco vazio e acusavam
 * falha onde o sistema estava certo.
 */
function cpfValido(semente) {
  const base = String(semente).padStart(9, '0').slice(-9).split('').map(Number);
  const digito = (nums) => {
    const peso = nums.length + 1;
    const soma = nums.reduce((acc, n, i) => acc + n * (peso - i), 0);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  const d1 = digito(base);
  const d2 = digito([...base, d1]);
  return [...base, d1, d2].join('');
}

const CPF = [1, 2, 3, 4, 5, 6].map((n) => cpfValido(100000000 + n * 7919));

function planilha(linhas) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(linhas), 'Plan1');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

async function importa(tk, buffer, nome) {
  const form = new FormData();
  form.append('file', new Blob([buffer]), nome);
  const r = await fetch(BASE + '/customers/import', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tk, Origin: 'http://localhost:3000' },
    body: form,
  });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* vazio */ }
  return { status: r.status, json, texto: texto.slice(0, 260) };
}

(async () => {
  if ((await p.customer.count()) > 50) {
    console.log('ABORTADO: banco alvo nao parece o schema de teste.');
    process.exit(1);
  }

  const [dev, op] = await Promise.all(
    ['qa.dev@teste.local', 'qa.operador@teste.local'].map((email) =>
      p.user.findFirst({ where: { email }, select: { id: true, email: true, role: true } }),
    ),
  );
  const tkDev = jwt.sign({ sub: dev.id, email: dev.email, role: dev.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const tkOp = jwt.sign({ sub: op.id, email: op.email, role: op.role }, process.env.JWT_SECRET, { expiresIn: '1h' });

  const antes = await p.customer.count();

  // ─── papel ───────────────────────────────────────────────────────────────
  const porOperador = await importa(tkOp, planilha([['nome'], ['X']]), 'x.xlsx');
  reg('I-01', 'operador importa planilha', 403, porOperador.status, porOperador.status === 403, '');

  // ─── caso principal, com acentuacao ─────────────────────────────────────
  const comAcento = [
    ['nome', 'cpf_cnpj', 'email', 'telefone'],
    ['João da Conceição', CPF[0], 'joao@teste.local', '11988887777'],
    ['Antônio Müller', CPF[1], 'antonio@teste.local', '11988886666'],
    ['Conceição Ramos-Órgão', CPF[2], 'conceicao@teste.local', '11988885555'],
  ];
  const ok1 = await importa(tkDev, planilha(comAcento), 'clientes.xlsx');
  reg('I-02', 'importa 3 clientes com acentuacao', '200/201', ok1.status, ok1.status < 300, ok1.texto.slice(0, 140));

  const joao = await p.customer.findFirst({ where: { cpfCnpj: CPF[0] }, select: { name: true } });
  reg('I-03', 'acentuacao preservada no banco', 'João da Conceição', String(joao?.name),
    joao?.name === 'João da Conceição', '');

  const antonio = await p.customer.findFirst({ where: { cpfCnpj: CPF[1] }, select: { name: true } });
  reg('I-04', 'trema e circunflexo preservados', 'Antônio Müller', String(antonio?.name),
    antonio?.name === 'Antônio Müller', '');

  // ─── idempotencia: reimportar o mesmo arquivo ───────────────────────────
  const dobra = await importa(tkDev, planilha(comAcento), 'clientes.xlsx');
  const depoisDobra = await p.customer.count({ where: { cpfCnpj: { in: [CPF[0], CPF[1], CPF[2]] } } });
  reg('I-05', 'reimportar o mesmo arquivo nao duplica', '3 clientes', depoisDobra + ' clientes',
    depoisDobra === 3, 'resposta: ' + dobra.texto.slice(0, 110));

  // ─── cabecalho deslocado (o use case procura a linha do cabecalho) ──────
  const deslocado = [
    ['Relatorio de inadimplentes'],
    ['gerado em 21/09/2026'],
    [''],
    ['nome', 'cpf_cnpj', 'email'],
    ['Maria Deslocada', CPF[3], 'maria@teste.local'],
  ];
  const ok2 = await importa(tkDev, planilha(deslocado), 'deslocado.xlsx');
  const maria = await p.customer.findFirst({ where: { cpfCnpj: CPF[3] } });
  reg('I-06', 'cabecalho na linha 4 e localizado', 'cliente importado', maria ? 'importado' : 'NAO importado',
    Boolean(maria), ok2.texto.slice(0, 120));

  // ─── linhas vazias e sem nome ───────────────────────────────────────────
  const comVazias = [
    ['nome', 'cpf_cnpj'],
    ['', ''],
    ['Sem Documento QA', ''],
    ['', CPF[4]],
    ['Valido QA', CPF[5]],
  ];
  const ok3 = await importa(tkDev, planilha(comVazias), 'vazias.xlsx');
  reg('I-07', 'planilha com linhas vazias', '200 com relatorio de rejeicao', ok3.status,
    ok3.status < 300, ok3.texto.slice(0, 150));

  const semNome = await p.customer.count({ where: { cpfCnpj: CPF[4] } });
  reg('I-08', 'linha sem nome NAO entra', '0', semNome, semNome === 0, '');

  // O endpoint tem limite de 5 importacoes por minuto e os casos acima ja
  // consumiram a cota — sem esta espera, os proximos medem 429 em vez da regra
  // que interessa (foi o que aconteceu na primeira execucao).
  console.log('aguardando a janela do limite de requisicoes (65s)...');
  await new Promise((r) => setTimeout(r, 65000));

  // ─── arquivo que nao e planilha ─────────────────────────────────────────
  const naoPlanilha = await importa(tkDev, Buffer.from('isto nao e uma planilha'), 'fake.xlsx');
  reg('I-09', 'arquivo que nao e planilha', '4xx', naoPlanilha.status,
    naoPlanilha.status >= 400 && naoPlanilha.status < 500, naoPlanilha.texto.slice(0, 120));

  // ─── planilha vazia ─────────────────────────────────────────────────────
  const vazia = await importa(tkDev, planilha([[]]), 'vazia.xlsx');
  reg('I-10', 'planilha sem nenhuma linha', '4xx ou relatorio vazio', vazia.status,
    vazia.status < 500, vazia.texto.slice(0, 120));

  // ─── sem cabecalho reconhecivel ─────────────────────────────────────────
  const semCabecalho = await importa(tkDev, planilha([['a', 'b'], ['1', '2']]), 'sem-cabecalho.xlsx');
  reg('I-11', 'planilha sem coluna nome/cpf', '4xx com mensagem clara', semCabecalho.status,
    semCabecalho.status >= 400 && semCabecalho.status < 500, semCabecalho.texto.slice(0, 140));

  // ─── acima do limite do interceptor (5MB) ───────────────────────────────
  const linhasGrandes = [['nome', 'cpf_cnpj']];
  for (let i = 0; i < 90000; i++) linhasGrandes.push(['Cliente ' + i + ' '.repeat(40), String(i).padStart(11, '0')]);
  const grande = planilha(linhasGrandes);
  const rGrande = await importa(tkDev, grande, 'grande.xlsx');
  reg('I-12', 'arquivo de ' + (grande.length / 1048576).toFixed(1) + 'MB (limite 5MB)', '413 ou 400',
    rGrande.status, rGrande.status === 413 || rGrande.status === 400, rGrande.texto.slice(0, 120));

  console.log('aguardando a janela do limite outra vez (65s)...');
  await new Promise((r) => setTimeout(r, 65000));

  // ─── limite de requisicoes do endpoint (5/min) ──────────────────────────
  let bloqueios = 0;
  for (let i = 0; i < 8; i++) {
    const r = await importa(tkDev, planilha([['nome'], ['Repetido ' + i]]), 'r.xlsx');
    if (r.status === 429) bloqueios++;
  }
  reg('I-13', '8 importacoes seguidas (limite 5/min)', 'alguma 429', bloqueios + ' bloqueios', bloqueios > 0, '');

  const depois = await p.customer.count();
  console.log('clientes antes:', antes, '| depois:', depois);
  console.log('');

  const falhas = casos.filter((c) => !c.ok);
  console.log('='.repeat(100));
  console.log('IMPORTACAO:', casos.length - falhas.length, 'de', casos.length, 'como esperado |', falhas.length, 'divergencias');
  console.log('='.repeat(100));
  for (const c of casos) {
    console.log(' ', (c.ok ? 'ok  ' : 'FALHA'), c.id.padEnd(6), String(c.esperado).padEnd(26),
      String(c.obtido).padEnd(20), c.oque.slice(0, 40));
    if (c.detalhe) console.log('         ', c.detalhe);
  }
})()
  .catch((e) => console.log('ERRO GERAL:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
