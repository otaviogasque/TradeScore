/**
 * Modelo do conteúdo do guia de uso.
 *
 * O guia nasce de `docs/_build/guia.template.html`, a mesma fonte que gera o
 * arquivo solto e o DOCX. `guia.content.ts` é GERADO a partir dele — o texto não
 * é escrito aqui. Assim a página em /docs, o HTML e o Word nunca divergem.
 *
 * Os tipos descrevem parágrafo, nota, tabela e figura como DADOS, não como HTML:
 * é o que permite renderizar tudo com os componentes e tokens do sistema em vez
 * de injetar marcação estranha ao design system.
 */

/// Cores das etiquetas de status citadas no texto do guia. São as mesmas seis do
/// token set "04 — Tags de Status" — o renderizador as mapeia para a Badge.
export type CorEtiqueta = 'verde' | 'vermelha' | 'laranja' | 'azul' | 'roxa' | 'cinza';

/// Marcadores da tabela de permissões: acesso completo, somente leitura, nenhum.
export type MarcaPermissao = 'C' | 'L' | 'X';

export type Inline =
    | { t: 'texto'; v: string }
    | { t: 'forte'; v: string }
    | { t: 'codigo'; v: string }
    | { t: 'etiqueta'; v: string; cor: CorEtiqueta }
    | { t: 'marca'; v: MarcaPermissao; nota?: string };

export type VarianteNota = 'importante' | 'dica' | 'pendente';

export interface Figura {
    t: 'figura';
    /// Nome do arquivo em /public/guia — sem caminho, para a pasta poder mudar.
    arquivo: string;
    alt: string;
    /// Número exibido na legenda. É a numeração do GUIA, que não é a mesma da
    /// documentação de referência (o guia mostra um subconjunto das telas).
    numero: string;
    legenda: Inline[];
    /// Dimensões reais do arquivo — reservam o espaço e evitam o pulo de layout.
    largura: number;
    altura: number;
}

export type Bloco =
    | { t: 'resumo'; texto: Inline[] }
    | { t: 'acesso'; rotulo: string; perfis: { nome: string; tem: boolean }[] }
    | { t: 'paragrafo'; texto: Inline[] }
    | { t: 'subtitulo'; texto: string }
    | { t: 'nota'; variante: VarianteNota; rotulo: string | null; corpo: Bloco[] }
    | { t: 'passos'; itens: Inline[][] }
    | { t: 'lista'; ordenada: boolean; itens: Inline[][] }
    | { t: 'tabela'; matriz: boolean; cabecalho: Inline[][]; linhas: Inline[][][] }
    | { t: 'caminhos'; itens: { de: string; texto: Inline[] }[] }
    | Figura;

export interface SecaoGuia {
    /// Âncora usada pelo índice (`s1`…`s14`).
    id: string;
    numero: string;
    titulo: string;
    blocos: Bloco[];
}

/// Agrupamento do índice ("Começando", "O dia a dia", …) — vem do próprio
/// template, não é inventado aqui.
export interface GrupoIndice {
    nome: string;
    secoes: string[];
}

export interface Guia {
    titulo: string;
    /// Linha de abertura, sob o título.
    abertura: string;
    versao: string;
    selos: string[];
    grupos: GrupoIndice[];
    secoes: SecaoGuia[];
    /// Parágrafos do rodapé do guia (procedência, aviso de dados fictícios).
    rodape: Inline[][];
}
