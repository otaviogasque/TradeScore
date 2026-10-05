/**
 * Produto exibido com a unidade da dívida entre parênteses: "0523 Mem (Tribo)".
 * Mesmo formato no filtro "Produto" e na linha embaixo do nome do aluno.
 */
export const productLabel = (name: string, unit: string | null | undefined): string =>
    unit ? `${name} (${unit})` : name;
