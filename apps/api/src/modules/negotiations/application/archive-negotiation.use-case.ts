import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse } from '../domain/negotiations.entity';
import { ResourceNotFoundException, InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { canArchiveNegotiation } from '../domain/negotiation-rules';
import { NegotiationStatus } from '../domain/negotiation-status';

@Injectable()
export class ArchiveNegotiationUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(id: string) {
    const negotiation = await this.negotiationsRepository.findById(id);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', id);

    if ((negotiation as any).archivedAt) {
      throw new InvalidOperationException('Negociação já está arquivada');
    }

    const currentStatus = negotiation.status as NegotiationStatus;
    if (!canArchiveNegotiation(currentStatus)) {
      throw new InvalidOperationException(
        `Negociação com status '${negotiation.status}' não pode ser arquivada — só negociações concluídas ou canceladas`,
      );
    }

    const updated = await this.negotiationsRepository.archive(id);
    return toNegotiationResponse(updated);
  }
}
