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

/**
 * Imagem acima de 3 MB: reduz no navegador em vez de recusar.
 *
 * Print de tela em PNG passa fácil de 3 MB (um PNG de 1200×1000 com ruído medido
 * em 3,6 MB foi recusado com "Arquivo muito grande"), e para quem envia isso
 * aparecia como "não aceita PNG". A imagem é redesenhada como JPEG (qualidade
 * alta, fundo branco no lugar da transparência), diminuindo o tamanho até caber.
 * O conteúdo continua legível; só o formato do arquivo salvo muda.
 *
 * Devolve o próprio arquivo quando já cabe, ou quando não é imagem — aí o
 * receiptFileProblem (chamado em prepareReceiptFile) diz o motivo da recusa.
 */
export async function shrinkReceiptImage(file: File): Promise<File> {
  if (file.size <= MAX_RECEIPT_BYTES) return file;
  if (file.type !== 'image/png' && file.type !== 'image/jpeg') return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  const nome = file.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg';
  const ladoMaior = Math.max(bitmap.width, bitmap.height);
  // Primeiro só recomprime; se não couber, reduz as dimensões aos poucos.
  const tentativas: Array<{ lado: number; qualidade: number }> = [
    { lado: ladoMaior, qualidade: 0.92 },
    { lado: Math.min(ladoMaior, 3000), qualidade: 0.85 },
    { lado: Math.min(ladoMaior, 2400), qualidade: 0.85 },
    { lado: Math.min(ladoMaior, 1800), qualidade: 0.8 },
  ];

  try {
    for (const { lado, qualidade } of tentativas) {
      const escala = lado / ladoMaior;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * escala));
      canvas.height = Math.max(1, Math.round(bitmap.height * escala));
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', qualidade));
      if (blob && blob.size <= MAX_RECEIPT_BYTES) {
        return new File([blob], nome, { type: 'image/jpeg', lastModified: Date.now() });
      }
    }
  } finally {
    bitmap.close();
  }
  return file;
}

/**
 * Prepara o arquivo escolhido para envio: reduz imagem grande e confere tipo,
 * extensão e tamanho. Devolve o arquivo a enviar ou a mensagem de recusa.
 */
export async function prepareReceiptFile(file: File): Promise<{ file: File; shrunk: boolean } | { error: string }> {
  const pronto = await shrinkReceiptImage(file);
  const problema = receiptFileProblem(pronto);
  if (problema) return { error: problema };
  return { file: pronto, shrunk: pronto !== file };
}

export const RECEIPT_SHRUNK_MESSAGE = 'Imagem acima de 3 MB: foi reduzida e convertida para JPG para poder ser enviada.';
