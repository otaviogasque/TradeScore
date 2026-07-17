import { randomUUID } from 'crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';
import { CreateReceiptDto } from '../presentation/create-receipt.dto';
import { toReceiptResponse } from '../domain/receipts.entity';

// First bytes that identify each allowed file type (magic bytes / file signatures).
// Only the first ~9 decoded bytes are needed — we never buffer the full upload.
const MAGIC_BYTES: Record<string, number[][]> = {
  'image/jpeg':       [[0xFF, 0xD8, 0xFF]],
  'image/png':        [[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]],
  'application/pdf':  [[0x25, 0x50, 0x44, 0x46]],   // %PDF
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
                      [[0x50, 0x4B, 0x03, 0x04]],   // PK.. (ZIP-based)
};

@Injectable()
export class CreateReceiptsUseCase {
  constructor(
    private readonly receiptsRepository: ReceiptsRepository,
    private readonly s3: S3StorageProvider,
  ) {}

  async execute(dto: CreateReceiptDto) {
    const mimeType = dto.fileUrl.split(';')[0].replace('data:', '');
    const base64Data = dto.fileUrl.split(';base64,')[1] ?? '';

    if (!this.hasValidMagicBytes(mimeType, base64Data)) {
      throw new BadRequestException('Conteúdo do arquivo não corresponde ao tipo declarado');
    }

    // Sem S3 configurado (ex.: dev local), mantém o comportamento antigo — guarda
    // o data URI inteiro no banco — em vez de quebrar o upload. Ver
    // ListReceiptsUseCase, que reconhece os dois formatos na leitura.
    let fileUrl = dto.fileUrl;
    if (this.s3.isConfigured()) {
      const key = `receipts/${dto.negotiationId}/${randomUUID()}-${sanitizeFileName(dto.fileName)}`;
      await this.s3.upload(Buffer.from(base64Data, 'base64'), key, mimeType);
      fileUrl = key;
    }

    const receipt = await this.receiptsRepository.create({ ...dto, fileUrl, mimeType });
    return toReceiptResponse(receipt);
  }

  private hasValidMagicBytes(mimeType: string, base64Data: string): boolean {
    const signatures = MAGIC_BYTES[mimeType];
    if (!signatures) return false;
    // Decode only the first 12 base64 chars → 9 bytes — enough for any signature above
    const header = Buffer.from(base64Data.substring(0, 12), 'base64');
    return signatures.some(sig => sig.every((byte, i) => header[i] === byte));
  }
}

// Nome de arquivo vem do cliente — nunca usar direto numa key do S3. Chaves do S3
// não têm conceito real de diretório (".." não "escapa" de nada), mas colapsa
// sequências de ".." mesmo assim para manter a key legível e sem ambiguidade.
function sanitizeFileName(fileName: string): string {
  return fileName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(-100);
}
