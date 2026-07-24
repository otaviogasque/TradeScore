import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse } from '../domain/negotiations.entity';

@Injectable()
export class GetNegotiationUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  // createdById: quando informado (OPERATOR), restringe a visibilidade à mesma
  // regra do GET /negotiations (list) — evita IDOR (acessar via UUID direto o
  // detalhe de uma negociação de outro operador).
  async execute(id: string, createdById?: string) {
    const negotiation = await this.negotiationsRepository.findById(id);
    if (!negotiation || (createdById && (negotiation as any).createdById !== createdById)) {
      throw new NotFoundException('Negociação não encontrada');
    }
    return toNegotiationResponse(negotiation);
  }
}
