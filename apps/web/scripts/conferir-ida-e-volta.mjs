/**
 * Confere que `analisar(formatar(x)) === x` para TODOS os trechos inline do guia.
 *
 * Por que isto existe: o editor de /docs converte cada bloco em uma linha de
 * texto com marcação mínima (`**negrito**`, `[[Etiqueta|cor]]`, `{C}`) e converte
 * de volta ao salvar. Se a volta perdesse um negrito ou uma etiqueta, quem
 * editasse um parágrafo apagaria a formatação sem ver — e o guia é justamente
 * onde ninguém vai reparar rápido.
 *
 * Roda com node puro (o projeto não tem jest nem vitest no front). Transpila o
 * módulo na mão porque são duas funções puras, sem dependência de runtime.
 *
 * Uso:  node scripts/conferir-ida-e-volta.mjs
 * Sai com código 1 se qualquer sequência divergir.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const MODULO = path.join(AQUI, '..', 'src', 'features', 'docs', 'lib', 'texto-editavel.ts');
const CONTEUDO = path.join(AQUI, '..', 'src', 'features', 'docs', 'content', 'guia.content.ts');

const ts = fs.readFileSync(MODULO, 'utf8');
const js = ts
    .replace(/^import[^;]+;/gm, '')
    .replace(/export const LEGENDA_MARCACAO[\s\S]*?\];/m, '')
    .replace(/:\s*CorEtiqueta\[\]/g, '')
    .replace(/:\s*MarcaPermissao\[\]/g, '')
    .replace(/:\s*Inline\[\]/g, '')
    .replace(/:\s*string\b/g, '')
    .replace(/:\s*number\b/g, '')
    .replace(/\bas CorEtiqueta\b/g, '')
    .replace(/\bas MarcaPermissao\b/g, '')
    .replace(/\bas string\[\]/g, '')
    .replace(/\bexport /g, '');
const { formatar, analisar } = new Function(`${js}\n return { formatar, analisar };`)();

const src = fs.readFileSync(CONTEUDO, 'utf8');
const guia = JSON.parse(src.slice(src.indexOf('= ') + 2).replace(/;\s*$/, ''));

// Toda sequência inline do guia, com o caminho de onde veio (para o erro dizer onde).
const sequencias = [];
const colher = (blocos, onde) => {
    for (const b of blocos) {
        for (const k of ['texto', 'legenda']) {
            if (Array.isArray(b[k])) sequencias.push([`${onde}.${b.t}.${k}`, b[k]]);
        }
        if (Array.isArray(b.itens)) {
            b.itens.forEach((item, i) => {
                if (Array.isArray(item)) sequencias.push([`${onde}.${b.t}.itens[${i}]`, item]);
                else if (Array.isArray(item?.texto)) sequencias.push([`${onde}.${b.t}.itens[${i}].texto`, item.texto]);
            });
        }
        if (Array.isArray(b.cabecalho)) b.cabecalho.forEach((c, i) => sequencias.push([`${onde}.tabela.cabecalho[${i}]`, c]));
        if (Array.isArray(b.linhas)) b.linhas.forEach((l, i) => l.forEach((c, j) => sequencias.push([`${onde}.tabela[${i}][${j}]`, c])));
        if (Array.isArray(b.corpo)) colher(b.corpo, onde);
    }
};
guia.secoes.forEach((s) => colher(s.blocos, s.id));

const B = String.fromCharCode(92); // barra invertida, sem depender do escape do shell
const bordas = [
    [{ t: 'texto', v: 'usa ** no meio' }],
    [{ t: 'texto', v: 'crase ` solta' }],
    [{ t: 'texto', v: 'chaves {C} literais' }],
    [{ t: 'texto', v: 'colchetes [[ soltos' }],
    [{ t: 'texto', v: `barra ${B} invertida` }],
    [{ t: 'texto', v: `${B}${B} duas barras` }],
    [{ t: 'texto', v: `termina com barra ${B}` }],
    [{ t: 'forte', v: `negrito com ${B} barra` }],
    [{ t: 'forte', v: 'negrito com | barra' }],
    [{ t: 'etiqueta', v: 'Com | barra', cor: 'verde' }],
    [{ t: 'texto', v: 'linha1\nlinha2' }],
    [{ t: 'marca', v: 'X' }],
];

let falhas = 0;
const porTipo = {};
const conferir = (onde, seq) => {
    seq.forEach((t) => { porTipo[t.t] = (porTipo[t.t] || 0) + 1; });
    const volta = analisar(formatar(seq));
    if (JSON.stringify(volta) !== JSON.stringify(seq)) {
        falhas += 1;
        if (falhas <= 5) {
            console.error(`\nDIVERGIU em ${onde}`);
            console.error('  original:', JSON.stringify(seq).slice(0, 240));
            console.error('  texto:   ', JSON.stringify(formatar(seq)).slice(0, 240));
            console.error('  de volta:', JSON.stringify(volta).slice(0, 240));
        }
    }
};

sequencias.forEach(([onde, seq]) => conferir(onde, seq));
bordas.forEach((seq, i) => conferir(`borda[${i}]`, seq));

console.log(`sequências do guia conferidas: ${sequencias.length}`);
console.log(`casos de borda conferidos:     ${bordas.length}`);
console.log('trechos por tipo:', JSON.stringify(porTipo));

if (falhas) {
    console.error(`\n✗ ${falhas} divergência(s) — a edição de /docs perderia formatação.`);
    process.exit(1);
}
console.log('\n✓ ida e volta sem perda em todas as sequências');
