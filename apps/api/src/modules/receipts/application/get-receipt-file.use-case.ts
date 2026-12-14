import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ReceiptsRepository } from '../infra/receipts.repository';
import { S3StorageProvider } from '../infra/s3-storage.provider';

/**
 * Link do arquivo de UM comprovante, gerado na hora de abrir.
 *
 * Por que existe: a listagem já devolve `fileUrl` assinada, mas ela vale 15 min
 * (S3StorageProvider). As telas carregam a lista ao abrir e guardavam essa URL;
 * quem clicava em "Ver comprovante" depois de 15 min recebia "Request has
 * expired" do S3, e só recarregando a página (nova listagem, nova URL) o arquivo
 * aparecia. Mesmo padrão de GetRenegotiationTermFileUseCase, que nunca teve o
 * problema por assinar na hora.
 *
 * Acesso: a mesma regra da listagem (ListReceiptsUseCase). Comprovante de
 * negociação, para o OPERATOR, só se a negociação for dele; comprovante de
 * parcela fica aberto a quem já enxerga o aluno.
 */
@Injectable()
export class GetReceiptFileUseCase {
  constructor(
    private readonly receiptsRepository: ReceiptsRepository,
    private readonly s3: S3StorageProvider,
  ) {}

  async execute(id: string, scopeToCreatedById?: string) {
    const receipt: any = await this.receiptsRepository.findById(id);
    if (!receipt || receipt.deletedAt) {
      throw new NotFoundException(`Comprovante com ID ${id} não encontrado`);
    }

    if (receipt.negotiationId && scopeToCreatedById) {
      const ownerId = await this.receiptsRepository.findNegotiationOwnerId(receipt.negotiationId);
      if (ownerId !== scopeToCreatedById) {
        throw new ForbiddenException('Acesso negado: comprovante de negociação de outro operador');
      }
    }

    const stored: string = receipt.fileUrl;
    const url = stored.startsWith('data:') || stored.startsWith('http') ? stored : await this.s3.getSignedUrl(stored);
    return { url, fileName: receipt.fileName, mimeType: receipt.mimeType ?? null };
  }
}
