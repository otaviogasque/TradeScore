import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';
import { toReceiptResponse } from '../domain/receipts.entity';

@Injectable()
export class ListReceiptsUseCase {
  constructor(
    private readonly receiptsRepository: ReceiptsRepository,
    private readonly s3: S3StorageProvider,
  ) {}

  // scopeToCreatedById: preenchido só para OPERATOR (ver ReceiptsController) —
  // sem ele, o id de uma negociação alheia devolvia os comprovantes dela com a
  // URL do arquivo já resolvida. Mesma regra de GetNegotiationUseCase, para as
  // duas telas concordarem sobre o que o operador enxerga.
  async execute(
    negotiationId?: string,
    status?: string,
    page = 1,
    limit = 25,
    scopeToCreatedById?: string,
    filters: { installmentId?: string; customerId?: string } = {},
  ) {
    if (negotiationId && scopeToCreatedById) {
      const ownerId = await this.receiptsRepository.findNegotiationOwnerId(negotiationId);
      if (!ownerId) {
        throw new NotFoundException(`Negociação com ID ${negotiationId} não encontrada`);
      }
      if (ownerId !== scopeToCreatedById) {
        throw new ForbiddenException('Acesso negado: negociação de outro operador');
      }
    }
    const { data: receipts, total } = filters.installmentId || filters.customerId
      ? await this.receiptsRepository.findAll(negotiationId, status, page, limit, filters)
      : await this.receiptsRepository.findAll(negotiationId, status, page, limit);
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
