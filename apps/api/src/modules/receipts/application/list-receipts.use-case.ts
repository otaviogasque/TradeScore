import { Injectable } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';
import { toReceiptResponse } from '../domain/receipts.entity';

@Injectable()
export class ListReceiptsUseCase {
  constructor(
    private readonly receiptsRepository: ReceiptsRepository,
    private readonly s3: S3StorageProvider,
  ) {}

  async execute(negotiationId?: string, status?: string, page = 1, limit = 25) {
    const { data: receipts, total } = await this.receiptsRepository.findAll(negotiationId, status, page, limit);
    const withResolvedUrls = await Promise.all(
      receipts.map(async (receipt) => ({ ...receipt, fileUrl: await this.resolveFileUrl(receipt.fileUrl) })),
    );
    return { data: withResolvedUrls.map(toReceiptResponse), total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
  }

  // fileUrl guarda o data URI completo (registros antigos, ou quando o S3 não
  // está configurado — ver CreateReceiptsUseCase) OU uma key do S3 (registros
  // novos com S3 configurado). Só a key precisa virar uma URL assinada agora.
  private async resolveFileUrl(stored: string): Promise<string> {
    if (stored.startsWith('data:') || stored.startsWith('http')) return stored;
    return this.s3.getSignedUrl(stored);
  }
}
