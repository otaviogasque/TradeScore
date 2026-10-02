/**
 * Arquivos mínimos e estruturalmente válidos de cada tipo de comprovante, para
 * os testes. Só usado em spec — não é importado por código de produção.
 */
const pad = (n: number) => Buffer.alloc(n, 0x20);

export const RECEIPT_FIXTURES = {
  jpeg: () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), Buffer.from('JFIF\0', 'latin1'), pad(100), Buffer.from([0xff, 0xd9])]),
  png: () =>
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from([0, 0, 0, 13]),
      Buffer.from('IHDR', 'latin1'),
      pad(17),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from('IEND', 'latin1'),
      pad(60),
    ]),
  pdf: () => Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n${' '.repeat(60)}\ntrailer << >>\n%%EOF\n`, 'latin1'),
  docx: () =>
    Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      pad(26),
      Buffer.from('[Content_Types].xml', 'latin1'),
      pad(40),
      Buffer.from('word/document.xml', 'latin1'),
      pad(40),
    ]),
};
