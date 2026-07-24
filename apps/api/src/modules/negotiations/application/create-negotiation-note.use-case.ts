import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class CreateNegotiationNoteUseCase {
  constructor(private readonly repo: NegotiationsRepository) {}

  // scopeToCreatedById: quando informado (OPERATOR), exige que a negociação
  // pertença a esse operador — evita anotar em negociação de outro operador
  // via UUID direto. `userId` é sempre o autor da nota, independente disso.
  async execute(negotiationId: string, userId: string, content: string, scopeToCreatedById?: string) {
    if (scopeToCreatedById) {
      const negotiation = await this.repo.findById(negotiationId);
      if (!negotiation || (negotiation as any).createdById !== scopeToCreatedById) {
        throw new NotFoundException('Negociação não encontrada');
      }
    }
    return this.repo.createNote(negotiationId, userId, content);
  }
}
