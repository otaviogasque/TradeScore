/**
 * Montagem e download de CSV — uma implementação para todas as exportações.
 *
 * Por que existe (02/10/2026): as cinco exportações (comissões, inadimplentes,
 * dashboard, negociações, pagamentos do mês) montavam o arquivo com
 * `valores.join(',')`, sem escapar nada. Dois problemas:
 *
 * 1. Injeção de fórmula (CSV injection, CWE-1236). Nome de aluno, e-mail e
 *    telefone vêm da importação de inadimplentes — dado de fora. Um aluno
 *    cadastrado como `=HYPERLINK("http://…","Clique")` vira fórmula ativa quando o
 *    gestor abre a exportação no Excel: link de phishing, ou exfiltração do
 *    conteúdo de outras células para um servidor externo.
 * 2. Colunas quebradas: vírgula, ponto e vírgula, aspas ou quebra de linha num
 *    nome deslocava o resto da linha.
 */

// O que o Excel, o LibreOffice e o Google Sheets interpretam como início de
// fórmula. Tab e CR entram porque alguns leitores os descartam e o caractere
// seguinte passa a ser o primeiro.
const INICIO_DE_FORMULA = /^[=+\-@\t\r]/;

// Número puro (com sinal, separador e % opcionais) não é fórmula e não pode
// executar nada — neutralizá-lo só poria um apóstrofo visível no meio dos dados
// ("'-3", "'+5,0%"). `=` nunca entra aqui: "=1" é fórmula.
const NUMERO_PURO = /^[+-]?\d[\d.,]*%?$/;

export type CsvValue = string | number | boolean | null | undefined;

/** Uma célula pronta para o arquivo: neutralizada e entre aspas. */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '""';
  let texto = String(value);

  // trimStart: há leitores que descartam espaço inicial, e aí " =1" vira "=1".
  const inicio = texto.trimStart();
  if (typeof value === 'string' && INICIO_DE_FORMULA.test(inicio) && !NUMERO_PURO.test(inicio)) {
    // Recomendação da OWASP: um apóstrofo na frente faz a planilha tratar a
    // célula como texto. O conteúdo fica visível e intacto, só não executa.
    texto = `'${texto}`;
  }

  // Sempre entre aspas, com aspas internas dobradas (RFC 4180): separador e
  // quebra de linha dentro do valor não quebram mais a linha.
  return `"${texto.replace(/"/g, '""')}"`;
}

export function toCsv(rows: CsvValue[][], separator: ',' | ';' = ';'): string {
  return rows.map((row) => row.map(csvCell).join(separator)).join('\r\n');
}

/**
 * Baixa o CSV. O BOM faz o Excel ler o arquivo como UTF-8 — sem ele, acento vira
 * "Ã§". Algumas exportações não o tinham.
 */
export function downloadCsv(fileName: string, rows: CsvValue[][], separator: ',' | ';' = ';'): void {
  const blob = new Blob(['﻿' + toCsv(rows, separator)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
