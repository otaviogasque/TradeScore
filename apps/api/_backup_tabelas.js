/**
 * Exporta para CSV as tabelas que a recarga toca, antes de rodá-la.
 *
 * Não há pg_dump nesta máquina, e ontem seguimos sem rede de proteção — a
 * limpeza funcionou, mas por sorte de as linhas novas estarem isoladas. Com o
 * dump, qualquer erro volta a ser reversível.
 *
 *   node ./_backup_tabelas.js <diretorio-destino>
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const fs = require('node:fs');
const path = require('node:path');

const DESTINO = process.argv[2];
if (!DESTINO) {
  console.log('uso: node ./_backup_tabelas.js <diretorio-destino>');
  process.exit(1);
}

const p = new PrismaClient();
const PAGINA = 20000;

// Escapa no formato RFC 4180: campo entre aspas quando contém vírgula, aspas
// ou quebra de linha; aspas internas duplicadas.
function celula(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

async function exportar(tabela) {
  const arquivo = path.join(DESTINO, tabela + '.csv');
  let total = 0;
  let colunas = null;
  const out = fs.createWriteStream(arquivo, { encoding: 'utf8' });

  for (let offset = 0; ; offset += PAGINA) {
    const linhas = await p.$queryRawUnsafe(
      `SELECT * FROM ${tabela} ORDER BY id LIMIT ${PAGINA} OFFSET ${offset}`,
    );
    if (linhas.length === 0) break;
    if (!colunas) {
      colunas = Object.keys(linhas[0]);
      out.write(colunas.join(',') + '\n');
    }
    for (const l of linhas) out.write(colunas.map((c) => celula(l[c])).join(',') + '\n');
    total += linhas.length;
    process.stdout.write(`\r  ${tabela}: ${total} linhas   `);
  }
  await new Promise((r) => out.end(r));
  process.stdout.write(`\r  ${tabela}: ${total} linhas -> ${path.basename(arquivo)}\n`);
  return total;
}

(async () => {
  fs.mkdirSync(DESTINO, { recursive: true });
  console.log('Exportando para', DESTINO);
  const resumo = {};
  for (const t of ['customers', 'financial_titles', 'installments', 'sync_source_records', 'sync_runs']) {
    resumo[t] = await exportar(t);
  }
  const manifesto = {
    geradoEm: new Date().toISOString(),
    motivo: 'backup antes da recarga do financial-sync pelo BigQuery',
    contagens: resumo,
  };
  fs.writeFileSync(path.join(DESTINO, 'manifesto.json'), JSON.stringify(manifesto, null, 2));
  console.log('\nmanifesto.json escrito');
  console.log(JSON.stringify(resumo));
})()
  .catch((e) => console.log('ERRO:', e.message.split('\n').slice(0, 3).join(' | ')))
  .finally(() => p.$disconnect());
