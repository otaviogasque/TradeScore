import { CorEtiqueta, Inline, MarcaPermissao } from '../types/guia.types';

/**
 * Converte `Inline[]` em uma linha de texto editável e de volta.
 *
 * O editor é uma caixa de texto simples, não um editor rico. Motivo: o que
 * envelhece no guia é a redação, e corrigir uma frase numa caixa de texto é mais
 * rápido e mais previsível que num editor rico — que ainda traria o problema de
 * colar HTML de fora para dentro do modelo de blocos.
 *
 * A marcação é mínima e existe só para o que o guia realmente usa:
 *
 *   **negrito**            → trecho em negrito
 *   `código`               → trecho monoespaçado
 *   [[Adimplente|verde]]   → etiqueta de status, nas seis cores do sistema
 *   {C} {L} {X}            → marcas da tabela de permissões
 *   \n                     → quebra de linha dentro do mesmo bloco
 *
 * A ida e a volta são conferidas contra o conteúdo real do guia — 545 sequências,
 * mais 12 casos de borda — por `node scripts/conferir-ida-e-volta.mjs`. Rode
 * depois de mexer aqui: se `analisar(formatar(x))` deixasse de bater com `x`, uma
 * edição inocente apagaria uma etiqueta ou um negrito sem ninguém perceber.
 */

const CORES: CorEtiqueta[] = ['verde', 'vermelha', 'laranja', 'azul', 'roxa', 'cinza'];
const MARCAS: MarcaPermissao[] = ['C', 'L', 'X'];

export const LEGENDA_MARCACAO = [
    { sintaxe: '**texto**', significa: 'negrito' },
    { sintaxe: '`texto`', significa: 'código' },
    { sintaxe: '[[Etiqueta|verde]]', significa: 'etiqueta de status' },
    { sintaxe: '{C}', significa: 'marca de permissão (C, L ou X)' },
];

/** Escapa os delimitadores da marcação quando eles aparecem no texto puro. */
function escapar(v: string): string {
    return v
        .replace(/\\/g, '\\\\')
        .replace(/\*\*/g, '\\*\\*')
        .replace(/`/g, '\\`')
        .replace(/\[\[/g, '\\[\\[')
        .replace(/\{([CLX])\}/g, '\\{$1\\}');
}

function desescapar(v: string): string {
    return v.replace(/\\(\\|\*|`|\[|\{|\}|\|)/g, '$1');
}

/** `Inline[]` → texto editável. */
export function formatar(trechos: Inline[]): string {
    return trechos
        .map((trecho) => {
            switch (trecho.t) {
                case 'texto':
                    return escapar(trecho.v);
                case 'forte':
                    return `**${escapar(trecho.v)}**`;
                case 'codigo':
                    return `\`${escapar(trecho.v)}\``;
                case 'etiqueta':
                    return `[[${escapar(trecho.v)}|${trecho.cor}]]`;
                case 'marca':
                    return `{${trecho.v}}`;
                default:
                    return '';
            }
        })
        .join('');
}

/**
 * Texto editável → `Inline[]`.
 *
 * Marcação não fechada é tratada como texto comum, de propósito: alguém digitando
 * "**" no meio de uma frase não deve receber um erro nem perder o parágrafo — o
 * pior caso aceitável é o asterisco aparecer literal na página.
 */
export function analisar(texto: string): Inline[] {
    const saida: Inline[] = [];
    let acumulado = '';
    let i = 0;

    const despejar = () => {
        if (acumulado !== '') {
            saida.push({ t: 'texto', v: desescapar(acumulado) });
            acumulado = '';
        }
    };

    while (i < texto.length) {
        // Escape explícito: consome os dois caracteres sem interpretar o segundo.
        if (texto[i] === '\\' && i + 1 < texto.length) {
            acumulado += texto.slice(i, i + 2);
            i += 2;
            continue;
        }

        if (texto.startsWith('**', i)) {
            const fim = acharFechamento(texto, i + 2, '**');
            if (fim > -1) {
                despejar();
                saida.push({ t: 'forte', v: desescapar(texto.slice(i + 2, fim)) });
                i = fim + 2;
                continue;
            }
        }

        if (texto[i] === '`') {
            const fim = acharFechamento(texto, i + 1, '`');
            if (fim > -1) {
                despejar();
                saida.push({ t: 'codigo', v: desescapar(texto.slice(i + 1, fim)) });
                i = fim + 1;
                continue;
            }
        }

        if (texto.startsWith('[[', i)) {
            const fim = acharFechamento(texto, i + 2, ']]');
            if (fim > -1) {
                const dentro = texto.slice(i + 2, fim);
                const corte = dentro.lastIndexOf('|');
                const rotulo = corte > -1 ? dentro.slice(0, corte) : dentro;
                const cor = corte > -1 ? dentro.slice(corte + 1).trim() : '';
                // Cor desconhecida cai em cinza em vez de virar erro: a etiqueta
                // continua aparecendo e o autor vê que precisa corrigir a cor.
                despejar();
                saida.push({
                    t: 'etiqueta',
                    v: desescapar(rotulo).trim(),
                    cor: (CORES as string[]).includes(cor) ? (cor as CorEtiqueta) : 'cinza',
                });
                i = fim + 2;
                continue;
            }
        }

        // `{C}` / `{L}` / `{X}` — as marcas da tabela de permissões. A lista vem de
        // MARCAS para não haver duas definições do conjunto válido.
        if (texto[i] === '{' && texto[i + 2] === '}' && (MARCAS as string[]).includes(texto[i + 1])) {
            despejar();
            saida.push({ t: 'marca', v: texto[i + 1] as MarcaPermissao });
            i += 3;
            continue;
        }

        acumulado += texto[i];
        i += 1;
    }

    despejar();
    return saida;
}

/** Índice do fechamento, pulando trechos escapados. -1 se não fechar. */
function acharFechamento(texto: string, desde: number, delimitador: string): number {
    let i = desde;
    while (i < texto.length) {
        if (texto[i] === '\\') { i += 2; continue; }
        if (texto.startsWith(delimitador, i)) return i;
        i += 1;
    }
    return -1;
}
