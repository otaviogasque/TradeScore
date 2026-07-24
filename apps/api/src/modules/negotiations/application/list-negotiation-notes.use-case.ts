import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class ListNegotiationNotesUseCase {
  constructor(private readonly repo: NegotiationsRepository) {}

  // createdById: quando informado (OPERATOR), exige que a negociação pertença a
  // esse operador antes de listar notas — evita IDOR via UUID direto.
  async execute(negotiationId: string, createdById?: string) {
    if (createdById) {
      const negotiation = await this.repo.findById(negotiationId);
      if (!negotiation || (negotiation as any).createdById !== createdById) {
        throw new NotFoundException('Negociação não encontrada');
      }
    }
    return this.repo.findNotesByNegotiationId(negotiationId);
  }
}
