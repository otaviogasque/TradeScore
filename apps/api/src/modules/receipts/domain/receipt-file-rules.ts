import { BadRequestException } from '@nestjs/common';

/**
 * O que um comprovante pode ser. Três checagens independentes, e o arquivo
 * precisa passar nas três — cada uma sozinha é contornável:
 *
 *   extensão     → o nome é escolhido por quem envia (`recibo.exe`)
 *   tipo (MIME)  → o `data:image/png;base64,` também é escrito por quem envia
 *   conteúdo     → os primeiros bytes, e a estrutura mínima do formato
 *
 * Antes de 02/10/2026 só tipo e assinatura curta eram conferidos: a extensão
 * não era olhada (um PNG chamado `.exe` passava e ficava salvo assim), o DOCX
 * aceitava qualquer ZIP (assinatura `PK`: .jar, .apk e ZIP comum passavam), e o
 * base64 não era validado — `Buffer.from` descarta caractere inválido em
 * silêncio, então o arquivo gravado podia não ser o que foi conferido.
 */

/**
 * Limite real de transporte, não escolha estética: a Vercel corta o corpo da
 * requisição em 4,5 MB antes de chegar à API, e o comprovante vai em base64 no
 * JSON (+33%). 3 MB de arquivo = ~4 MB de corpo. O limite anterior, ~7,5 MB, era
 * inalcançável: acima de ~3,3 MB o upload já falhava com erro genérico da Vercel.
 */
export const MAX_RECEIPT_BYTES = 3 * 1024 * 1024;
const MIN_RECEIPT_BYTES = 64;

interface TipoPermitido {
  extensoes: string[];
  rotulo: string;
  confere: (b: Buffer) => boolean;
}

const comeca = (b: Buffer, assinatura: number[], deslocamento = 0) =>
  assinatura.every((byte, i) => b[deslocamento + i] === byte);

const contem = (b: Buffer, texto: string) => b.includes(Buffer.from(texto, 'latin1'));

export const TIPOS_PERMITIDOS: Record<string, TipoPermitido> = {
  'image/jpeg': {
    extensoes: ['jpg', 'jpeg'],
    rotulo: 'JPEG',
    // SOI (FF D8) seguido de um marcador (FF xx). O fim do arquivo NÃO é exigido:
    // "foto com movimento" de celular (Samsung, Google) grava um vídeo DEPOIS do
    // marcador de fim, e foto é o comprovante mais comum — exigir o EOI no fim
    // recusaria justamente ela.
    confere: (b) => comeca(b, [0xff, 0xd8, 0xff]) && b[3] >= 0xc0 && b[3] !== 0xff,
  },
  'image/png': {
    extensoes: ['png'],
    rotulo: 'PNG',
    // Assinatura de 8 bytes e IHDR como primeiro bloco — obrigatório pela
    // especificação, então todo PNG de verdade tem, e um arquivo qualquer com só
    // a assinatura colada na frente não.
    confere: (b) =>
      comeca(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) &&
      b.subarray(12, 16).toString('latin1') === 'IHDR',
  },
  'application/pdf': {
    extensoes: ['pdf'],
    rotulo: 'PDF',
    // %PDF- no início e um %%EOF em algum ponto (PDF salvo por partes tem vários,
    // e alguns geradores deixam bytes depois do último).
    confere: (b) => comeca(b, [0x25, 0x50, 0x44, 0x46, 0x2d]) && contem(b, '%%EOF'),
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    extensoes: ['docx'],
    rotulo: 'DOCX',
    // ZIP com as entradas que fazem dele um documento do Word. Os nomes das
    // entradas ficam sem compressão no ZIP, então dá para procurá-los direto.
    // vbaProject.bin = macro: documento com macro é .docm, não .docx.
    confere: (b) =>
      comeca(b, [0x50, 0x4b, 0x03, 0x04]) &&
      contem(b, '[Content_Types].xml') &&
      contem(b, 'word/document.xml') &&
      !contem(b, 'vbaProject.bin'),
  },
};

const DATA_URI = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/;

const listaPermitida = () => Object.values(TIPOS_PERMITIDOS).map((t) => t.rotulo).join(', ');

/**
 * Valida o comprovante e devolve o tipo e os bytes — exatamente os bytes que
 * foram conferidos, para quem grava não decodificar de novo outra coisa.
 */
export function validateReceiptFile(dataUri: string, fileName: string): { mimeType: string; buffer: Buffer } {
  const m = DATA_URI.exec(dataUri);
  if (!m) {
    throw new BadRequestException(`Arquivo inválido. Envie um comprovante em ${listaPermitida()}.`);
  }
  const [, mimeType, base64] = m;

  const tipo = TIPOS_PERMITIDOS[mimeType];
  if (!tipo) {
    throw new BadRequestException(`Tipo de arquivo não permitido. Permitido: ${listaPermitida()}.`);
  }

  const extensao = /\.([a-z0-9]+)$/i.exec(fileName.trim())?.[1]?.toLowerCase();
  if (!extensao || !tipo.extensoes.includes(extensao)) {
    throw new BadRequestException(
      `A extensão do arquivo não corresponde ao tipo ${tipo.rotulo} (esperado: .${tipo.extensoes.join(' ou .')}).`,
    );
  }

  // Tamanho pelo base64, antes de decodificar: não aloca 10 MB para recusar.
  const tamanho = Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
  if (tamanho > MAX_RECEIPT_BYTES) {
    throw new BadRequestException(`Arquivo muito grande. Máximo: ${MAX_RECEIPT_BYTES / 1024 / 1024} MB.`);
  }
  if (tamanho < MIN_RECEIPT_BYTES) {
    throw new BadRequestException('Arquivo vazio ou corrompido.');
  }

  const buffer = Buffer.from(base64, 'base64');
  if (!tipo.confere(buffer)) {
    throw new BadRequestException(`O conteúdo do arquivo não é um ${tipo.rotulo} válido.`);
  }

  return { mimeType, buffer };
}
