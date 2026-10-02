/**
 * Pré-checagem do comprovante no navegador: tipo, extensão e tamanho.
 *
 * Só para avisar antes de enviar — o servidor refaz tudo e ainda confere o
 * conteúdo (apps/api/src/modules/receipts/domain/receipt-file-rules.ts), que é a
 * regra de verdade. As duas listas precisam andar juntas.
 *
 * O `accept` do <input> não basta: ele só filtra a janela de escolher arquivo.
 * Arrastar, colar (Ctrl+V) ou trocar o filtro para "Todos os arquivos" passa por
 * fora dele.
 */

// 3 MB: o comprovante vai em base64 no JSON, e a Vercel corta o corpo em 4,5 MB.
export const MAX_RECEIPT_BYTES = 3 * 1024 * 1024;

const PERMITIDOS: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'application/pdf': ['pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
};

export const RECEIPT_ACCEPT = Object.keys(PERMITIDOS).join(',');

/** Mensagem do problema, ou null se o arquivo pode ser enviado. */
export function receiptFileProblem(file: File): string | null {
  const extensoes = PERMITIDOS[file.type];
  if (!extensoes) return 'Tipo de arquivo não permitido. Envie JPEG, PNG, PDF ou DOCX.';

  // Imagem colada (Ctrl+V) chega como "image.png", então a regra vale igual.
  const extensao = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  if (!extensao || !extensoes.includes(extensao)) {
    return `A extensão do arquivo não corresponde ao tipo (esperado: .${extensoes.join(' ou .')}).`;
  }

  if (file.size > MAX_RECEIPT_BYTES) {
    const mb = (file.size / 1024 / 1024).toFixed(1).replace('.', ',');
    return `Arquivo muito grande (${mb} MB). Máximo: 3 MB.`;
  }
  if (file.size === 0) return 'Arquivo vazio.';

  return null;
}
