import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse, NEGOTIATION_STATUS_TO_PRISMA } from '../domain/negotiations.entity';
import { ResourceNotFoundException, InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { canCloseNegotiation } from '../domain/negotiation-rules';
import { NegotiationStatus } from '../domain/negotiation-status';

@Injectable()
export class CloseNegotiationUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(id: string, reason?: string) {
    const negotiation = await this.negotiationsRepository.findById(id);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', id);

    const currentStatus = negotiation.status as NegotiationStatus;
    if (!canCloseNegotiation(currentStatus)) {
      throw new InvalidOperationException(
        `Negociação com status '${negotiation.status}' não pode ser encerrada`,
      );
    }

    const updated = await this.negotiationsRepository.update(id, {
      status: NEGOTIATION_STATUS_TO_PRISMA[NegotiationStatus.CANCELLED] as any,
      notes: reason
        ? `${negotiation.notes ? negotiation.notes + '\n' : ''}Encerrada: ${reason}`
        : negotiation.notes,
    });

    return toNegotiationResponse(updated);
  }
}
