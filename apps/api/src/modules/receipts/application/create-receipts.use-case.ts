import { BadRequestException, Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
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
  constructor(private readonly receiptsRepository: ReceiptsRepository) {}

  async execute(dto: CreateReceiptDto) {
    const mimeType = dto.fileUrl.split(';')[0].replace('data:', '');
    const base64Data = dto.fileUrl.split(';base64,')[1] ?? '';

    if (!this.hasValidMagicBytes(mimeType, base64Data)) {
      throw new BadRequestException('Conteúdo do arquivo não corresponde ao tipo declarado');
    }

    const receipt = await this.receiptsRepository.create({ ...dto, mimeType });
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
