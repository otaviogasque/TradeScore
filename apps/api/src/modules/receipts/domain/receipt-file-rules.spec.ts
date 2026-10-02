import { MAX_RECEIPT_BYTES, validateReceiptFile } from './receipt-file-rules';
import { RECEIPT_FIXTURES } from './receipt-file-fixtures';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const uri = (mime: string, buf: Buffer) => `data:${mime};base64,${buf.toString('base64')}`;

describe('validateReceiptFile', () => {
  describe('aceita comprovante legítimo', () => {
    it.each([
      ['image/jpeg', 'foto.jpg', RECEIPT_FIXTURES.jpeg()],
      ['image/jpeg', 'FOTO.JPEG', RECEIPT_FIXTURES.jpeg()],
      ['image/png', 'print.png', RECEIPT_FIXTURES.png()],
      ['application/pdf', 'Comprovante PIX.PDF', RECEIPT_FIXTURES.pdf()],
      [DOCX, 'carta.docx', RECEIPT_FIXTURES.docx()],
    ])('%s como %s', (mime, nome, buf) => {
      const r = validateReceiptFile(uri(mime, buf), nome);
      expect(r.mimeType).toBe(mime);
      expect(r.buffer.equals(buf)).toBe(true);
    });

    // Foto com movimento (Samsung/Google): vídeo gravado DEPOIS do fim do JPEG.
    it('JPEG com dados depois do marcador de fim', () => {
      const foto = Buffer.concat([RECEIPT_FIXTURES.jpeg(), Buffer.alloc(500, 0x42)]);
      expect(() => validateReceiptFile(uri('image/jpeg', foto), 'foto.jpg')).not.toThrow();
    });
  });

  describe('extensão', () => {
    it.each([
      ['PNG verdadeiro chamado .exe', 'image/png', 'recibo.exe', RECEIPT_FIXTURES.png()],
      ['dupla extensão', 'application/pdf', 'recibo.pdf.exe', RECEIPT_FIXTURES.pdf()],
      ['PDF chamado .png', 'application/pdf', 'recibo.png', RECEIPT_FIXTURES.pdf()],
      ['sem extensão', 'image/png', 'recibo', RECEIPT_FIXTURES.png()],
      ['.html', 'image/png', 'pagina.html', RECEIPT_FIXTURES.png()],
    ])('recusa %s', (_caso, mime, nome, buf) => {
      expect(() => validateReceiptFile(uri(mime, buf), nome)).toThrow(/extensão/);
    });
  });

  describe('tipo declarado', () => {
    it.each(['image/svg+xml', 'text/html', 'application/zip', 'application/x-msdownload', 'image/gif'])(
      'recusa %s',
      (mime) => {
        expect(() => validateReceiptFile(uri(mime, RECEIPT_FIXTURES.png()), 'x.png')).toThrow(/não permitido/);
      },
    );
  });

  describe('conteúdo (magic bytes e estrutura)', () => {
    it('SVG com script declarado como PNG', () => {
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'.padEnd(120));
      expect(() => validateReceiptFile(uri('image/png', svg), 'x.png')).toThrow(/não é um PNG/);
    });

    it('PNG só com a assinatura colada na frente, sem IHDR', () => {
      const falso = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100, 0x41)]);
      expect(() => validateReceiptFile(uri('image/png', falso), 'x.png')).toThrow(/não é um PNG/);
    });

    it('PDF sem %%EOF', () => {
      const falso = Buffer.from(`%PDF-1.4\n${'x'.repeat(100)}`);
      expect(() => validateReceiptFile(uri('application/pdf', falso), 'x.pdf')).toThrow(/não é um PDF/);
    });

    // Antes: qualquer ZIP passava como DOCX (assinatura "PK").
    it('ZIP qualquer (ex.: .jar) declarado como DOCX', () => {
      const jar = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('META-INF/MANIFEST.MF'.padEnd(120), 'latin1')]);
      expect(() => validateReceiptFile(uri(DOCX, jar), 'x.docx')).toThrow(/não é um DOCX/);
    });

    it('DOCX com macro (vbaProject.bin)', () => {
      const comMacro = Buffer.concat([RECEIPT_FIXTURES.docx(), Buffer.from('word/vbaProject.bin', 'latin1')]);
      expect(() => validateReceiptFile(uri(DOCX, comMacro), 'x.docx')).toThrow(/não é um DOCX/);
    });
  });

  describe('base64 e tamanho', () => {
    // Antes Buffer.from descartava o caractere inválido e gravava outra coisa.
    it('recusa base64 com caractere inválido', () => {
      const valido = RECEIPT_FIXTURES.png().toString('base64');
      expect(() => validateReceiptFile(`data:image/png;base64,${valido.slice(0, 20)}<script>${valido.slice(20)}`, 'x.png')).toThrow(
        /Arquivo inválido/,
      );
    });

    it('recusa data URI com parâmetro extra ou sem base64', () => {
      expect(() => validateReceiptFile(`data:image/png;charset=utf-8;base64,AAAA`, 'x.png')).toThrow(/Arquivo inválido/);
      expect(() => validateReceiptFile(`data:image/png,${'A'.repeat(100)}`, 'x.png')).toThrow(/Arquivo inválido/);
    });

    it(`recusa acima de ${MAX_RECEIPT_BYTES / 1024 / 1024} MB, antes de decodificar`, () => {
      const grande = Buffer.concat([RECEIPT_FIXTURES.png(), Buffer.alloc(MAX_RECEIPT_BYTES)]);
      expect(() => validateReceiptFile(uri('image/png', grande), 'x.png')).toThrow(/muito grande/);
    });

    it('aceita exatamente no limite', () => {
      const png = RECEIPT_FIXTURES.png();
      const noLimite = Buffer.concat([png, Buffer.alloc(MAX_RECEIPT_BYTES - png.length)]);
      expect(() => validateReceiptFile(uri('image/png', noLimite), 'x.png')).not.toThrow();
    });

    it('recusa arquivo vazio', () => {
      expect(() => validateReceiptFile('data:image/png;base64,', 'x.png')).toThrow(/vazio/);
    });
  });
});
