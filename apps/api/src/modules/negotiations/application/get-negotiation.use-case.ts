import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse } from '../domain/negotiations.entity';

@Injectable()
export class GetNegotiationUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(id: string) {
    const negotiation = await this.negotiationsRepository.findById(id);
    if (!negotiation) throw new NotFoundException('Negociação não encontrada');
    return toNegotiationResponse(negotiation);
  }
}
