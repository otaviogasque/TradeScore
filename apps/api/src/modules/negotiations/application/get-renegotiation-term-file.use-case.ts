import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { S3StorageProvider } from '../../receipts/infra/s3-storage.provider';
import { ResourceNotFoundException } from '../../../shared/exceptions/app.exceptions';

/**
 * Link para abrir o termo assinado. A key do S3 nunca sai na listagem de
 * negociações (toNegotiationResponse só diz se há arquivo); a URL assinada é
 * gerada aqui, na hora, e expira sozinha — mesmo cuidado dos comprovantes.
 */
@Injectable()
export class GetRenegotiationTermFileUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly s3: S3StorageProvider,
  ) {}

  async execute(negotiationId: string) {
    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', negotiationId);
    const stored = negotiation.termFileUrl;
    if (!stored) throw new ResourceNotFoundException('Termo de renegociação', negotiationId);

    const url = stored.startsWith('data:') || stored.startsWith('http') ? stored : await this.s3.getSignedUrl(stored);
    return { url, fileName: negotiation.termFileName, mimeType: negotiation.termMimeType };
  }
}
