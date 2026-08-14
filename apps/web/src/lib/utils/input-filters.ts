/**
 * Filtros aplicados NO onChange, não na validação do submit.
 *
 * A diferença importa: validar no submit deixa o operador digitar errado e só
 * descobrir depois. Filtrando na digitação, o caractere inválido simplesmente não
 * entra — não há erro para exibir nem correção para fazer.
 *
 * Todos são idempotentes e seguros para colar texto: um `Ctrl+V` de "(46) 99999-9999"
 * em `onlyDigits` resulta em "46999999999".
 */

/**
 * Nome de pessoa, país, cidade, estado: letras (com acento), espaço, hífen e
 * apóstrofo. Sem dígitos e sem símbolos.
 *
 * Hífen e apóstrofo ficam de propósito — "Ana-Maria", "D'Ávila" e "Sant'Ana" são
 * nomes válidos, e bloqueá-los impediria cadastro legítimo. Ponto NÃO entra: abre
 * porta para abreviação ("Jr.") mas também para lixo colado.
 */
export const onlyLetters = (value: string): string =>
    value.replace(/[^\p{L}\s'-]/gu, '');

/** Telefone, CPF/CNPJ, CEP: apenas dígitos. Máscara é problema da exibição. */
export const onlyDigits = (value: string): string => value.replace(/\D/g, '');

/**
 * DDI: dígitos com um "+" opcional no início. "+55" e "55" são ambos aceitos
 * porque o backend normaliza, mas "+" no meio ("5+5") não.
 */
export const ddiFilter = (value: string): string => {
    const hasPlus = value.startsWith('+');
    const digits = value.replace(/\D/g, '');
    return hasPlus ? `+${digits}` : digits;
};
