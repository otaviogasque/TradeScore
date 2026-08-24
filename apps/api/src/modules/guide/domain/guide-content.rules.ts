import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

/**
 * Validação da árvore de blocos do guia antes de gravar.
 *
 * Existe porque o conteúdo salvo aqui é renderizado direto pela página /docs: um
 * bloco com tipo desconhecido ou campo faltando quebraria a tela para todo mundo,
 * e o erro apareceria longe da causa. Só ADMIN/DEV chegam nesta rota, então isto
 * não é barreira contra ataque — é barreira contra payload errado (cliente
 * desatualizado, edição concorrente, requisição montada à mão).
 *
 * Espelha `apps/web/src/features/docs/types/guia.types.ts`. Mexeu lá, mexa aqui.
 */

const TIPOS_INLINE = new Set(['texto', 'forte', 'codigo', 'etiqueta', 'marca']);
const CORES_ETIQUETA = new Set(['verde', 'vermelha', 'laranja', 'azul', 'roxa', 'cinza']);
const MARCAS = new Set(['C', 'L', 'X']);
const VARIANTES_NOTA = new Set(['importante', 'dica', 'pendente']);

// Limites generosos para o conteúdo real (a maior seção tem ~40 blocos, o maior
// parágrafo ~600 caracteres) e apertados o bastante para um payload absurdo não
// virar 10 MB de JSON no banco.
const MAX_BLOCOS_POR_SECAO = 200;
const MAX_TRECHOS_POR_TEXTO = 200;
const MAX_CARACTERES_TRECHO = 4000;
const MAX_ITENS_LISTA = 100;
const MAX_LINHAS_TABELA = 200;
const MAX_COLUNAS_TABELA = 12;
const MAX_PROFUNDIDADE_NOTA = 2;

function erro(caminho: string, detalhe: string): never {
  throw new InvalidOperationException(`Conteúdo do guia inválido em ${caminho}: ${detalhe}`);
}

function validarTexto(valor: unknown, caminho: string): void {
  if (!Array.isArray(valor)) erro(caminho, 'esperava uma lista de trechos');
  if (valor.length > MAX_TRECHOS_POR_TEXTO) erro(caminho, `mais de ${MAX_TRECHOS_POR_TEXTO} trechos`);

  valor.forEach((trecho: any, i) => {
    const onde = `${caminho}[${i}]`;
    if (!trecho || typeof trecho !== 'object') erro(onde, 'trecho não é um objeto');
    if (!TIPOS_INLINE.has(trecho.t)) erro(onde, `tipo de trecho desconhecido: ${JSON.stringify(trecho.t)}`);
    if (typeof trecho.v !== 'string') erro(onde, 'trecho sem texto (v)');
    if (trecho.v.length > MAX_CARACTERES_TRECHO) erro(onde, `trecho com mais de ${MAX_CARACTERES_TRECHO} caracteres`);
    if (trecho.t === 'etiqueta' && !CORES_ETIQUETA.has(trecho.cor)) {
      erro(onde, `cor de etiqueta inválida: ${JSON.stringify(trecho.cor)}`);
    }
    if (trecho.t === 'marca' && !MARCAS.has(trecho.v)) {
      erro(onde, `marca de permissão inválida: ${JSON.stringify(trecho.v)}`);
    }
  });
}

function validarListaDeTextos(itens: unknown, caminho: string, maximo: number): void {
  if (!Array.isArray(itens)) erro(caminho, 'esperava uma lista');
  if (itens.length > maximo) erro(caminho, `mais de ${maximo} itens`);
  itens.forEach((item, i) => validarTexto(item, `${caminho}[${i}]`));
}

function validarBloco(bloco: any, caminho: string, profundidade: number): void {
  if (!bloco || typeof bloco !== 'object') erro(caminho, 'bloco não é um objeto');

  switch (bloco.t) {
    case 'resumo':
    case 'paragrafo':
      validarTexto(bloco.texto, `${caminho}.texto`);
      return;

    case 'subtitulo':
      if (typeof bloco.texto !== 'string') erro(caminho, 'subtítulo sem texto');
      if (bloco.texto.length > MAX_CARACTERES_TRECHO) erro(caminho, 'subtítulo longo demais');
      return;

    case 'acesso':
      if (typeof bloco.rotulo !== 'string') erro(caminho, 'bloco de acesso sem rótulo');
      if (!Array.isArray(bloco.perfis)) erro(`${caminho}.perfis`, 'esperava uma lista');
      bloco.perfis.forEach((perfil: any, i: number) => {
        if (typeof perfil?.nome !== 'string') erro(`${caminho}.perfis[${i}]`, 'perfil sem nome');
        if (typeof perfil?.tem !== 'boolean') erro(`${caminho}.perfis[${i}]`, 'perfil sem o campo tem');
      });
      return;

    case 'nota':
      if (!VARIANTES_NOTA.has(bloco.variante)) {
        erro(caminho, `variante de nota inválida: ${JSON.stringify(bloco.variante)}`);
      }
      if (bloco.rotulo !== null && typeof bloco.rotulo !== 'string') {
        erro(caminho, 'rótulo da nota deve ser texto ou nulo');
      }
      if (!Array.isArray(bloco.corpo)) erro(`${caminho}.corpo`, 'esperava uma lista de blocos');
      // Nota dentro de nota dentro de nota não existe no guia e seria só um jeito
      // de fazer o validador recursivo trabalhar de graça.
      if (profundidade >= MAX_PROFUNDIDADE_NOTA) erro(caminho, 'notas aninhadas demais');
      bloco.corpo.forEach((filho: any, i: number) =>
        validarBloco(filho, `${caminho}.corpo[${i}]`, profundidade + 1),
      );
      return;

    case 'passos':
      validarListaDeTextos(bloco.itens, `${caminho}.itens`, MAX_ITENS_LISTA);
      return;

    case 'lista':
      if (typeof bloco.ordenada !== 'boolean') erro(caminho, 'lista sem o campo ordenada');
      validarListaDeTextos(bloco.itens, `${caminho}.itens`, MAX_ITENS_LISTA);
      return;

    case 'tabela': {
      if (typeof bloco.matriz !== 'boolean') erro(caminho, 'tabela sem o campo matriz');
      validarListaDeTextos(bloco.cabecalho, `${caminho}.cabecalho`, MAX_COLUNAS_TABELA);
      if (!Array.isArray(bloco.linhas)) erro(`${caminho}.linhas`, 'esperava uma lista');
      if (bloco.linhas.length > MAX_LINHAS_TABELA) erro(`${caminho}.linhas`, `mais de ${MAX_LINHAS_TABELA} linhas`);
      bloco.linhas.forEach((linha: any, i: number) =>
        validarListaDeTextos(linha, `${caminho}.linhas[${i}]`, MAX_COLUNAS_TABELA),
      );
      return;
    }

    case 'caminhos':
      if (!Array.isArray(bloco.itens)) erro(`${caminho}.itens`, 'esperava uma lista');
      bloco.itens.forEach((item: any, i: number) => {
        if (typeof item?.de !== 'string') erro(`${caminho}.itens[${i}]`, 'caminho sem a origem (de)');
        validarTexto(item?.texto, `${caminho}.itens[${i}].texto`);
      });
      return;

    case 'figura':
      // Nome de arquivo, dimensões e alt NÃO são editáveis pela tela — a edição
      // alcança só a legenda. Validar tudo aqui garante que um cliente com bug
      // não grave uma figura sem arquivo (imagem quebrada) nem aponte para fora
      // da pasta pública.
      if (typeof bloco.arquivo !== 'string' || !/^fig-\d{2}\.jpg$/.test(bloco.arquivo)) {
        erro(caminho, `nome de arquivo de figura inesperado: ${JSON.stringify(bloco.arquivo)}`);
      }
      if (typeof bloco.numero !== 'string') erro(caminho, 'figura sem número');
      if (typeof bloco.alt !== 'string') erro(caminho, 'figura sem texto alternativo');
      if (!Number.isInteger(bloco.largura) || bloco.largura <= 0) erro(caminho, 'largura de figura inválida');
      if (!Number.isInteger(bloco.altura) || bloco.altura <= 0) erro(caminho, 'altura de figura inválida');
      validarTexto(bloco.legenda, `${caminho}.legenda`);
      return;

    default:
      erro(caminho, `tipo de bloco desconhecido: ${JSON.stringify(bloco.t)}`);
  }
}

/** Valida a lista de blocos de uma seção. Lança 422 com o caminho do problema. */
export function assertBlocosValidos(blocos: unknown): void {
  if (!Array.isArray(blocos)) erro('blocos', 'esperava uma lista de blocos');
  if (blocos.length === 0) erro('blocos', 'a seção ficaria sem nenhum bloco');
  if (blocos.length > MAX_BLOCOS_POR_SECAO) erro('blocos', `mais de ${MAX_BLOCOS_POR_SECAO} blocos`);
  blocos.forEach((bloco, i) => validarBloco(bloco, `blocos[${i}]`, 0));
}

/// Âncoras aceitas: `s1`…`s99` (seção do template) e `c1`…`c999` (seção criada no
/// sistema). Impede gravar linha para seção inexistente por erro de digitação na
/// URL, e mantém os dois espaços de nome separados.
export function assertSectionIdValido(sectionId: string): void {
  if (!/^s\d{1,2}$/.test(sectionId) && !/^c\d{1,3}$/.test(sectionId)) {
    throw new InvalidOperationException(
      `Seção inválida: ${sectionId}. Use a âncora do guia, como "s4" ou "c1".`,
    );
  }
}

/// Próxima âncora livre para uma seção criada: c1, c2, c3…
export function proximaAncoraCriada(existentes: string[]): string {
  const usados = existentes
    .map((id) => /^c(\d{1,3})$/.exec(id))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[1]));
  const proximo = usados.length ? Math.max(...usados) + 1 : 1;
  if (proximo > 999) {
    throw new InvalidOperationException('Limite de seções criadas pelo sistema atingido');
  }
  return `c${proximo}`;
}
