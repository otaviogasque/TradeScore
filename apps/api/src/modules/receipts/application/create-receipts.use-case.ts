import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';
import { CreateReceiptDto } from '../presentation/create-receipt.dto';
import { toReceiptResponse } from '../domain/receipts.entity';
import { validateReceiptFile } from '../domain/receipt-file-rules';

@Injectable()
export class CreateReceiptsUseCase {
  constructor(
    private readonly receiptsRepository: ReceiptsRepository,
    private readonly s3: S3StorageProvider,
  ) {}

  async execute(dto: CreateReceiptDto) {
    // Extensão, tipo, tamanho e conteúdo — ver receipt-file-rules.ts.
    const { mimeType, buffer } = validateReceiptFile(dto.fileUrl, dto.fileName);

    // Sem S3 configurado (ex.: dev local), mantém o comportamento antigo — guarda
    // o data URI inteiro no banco — em vez de quebrar o upload. Ver
    // ListReceiptsUseCase, que reconhece os dois formatos na leitura.
    let fileUrl = dto.fileUrl;
    if (this.s3.isConfigured()) {
      const key = `receipts/${dto.negotiationId}/${randomUUID()}-${sanitizeFileName(dto.fileName)}`;
      // Os bytes que foram conferidos, não uma nova decodificação do texto.
      await this.s3.upload(buffer, key, mimeType);
      fileUrl = key;
    }

    const receipt = await this.receiptsRepository.create({ ...dto, fileUrl, mimeType });
    return toReceiptResponse(receipt);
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
