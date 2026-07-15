import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse } from '../domain/negotiations.entity';

// Traz de volta uma negociação descartada (soft-delete reversível) — idempotente:
// restaurar uma negociação que já não está descartada não é um erro, só um no-op.
@Injectable()
export class RestoreNegotiationUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(id: string) {
    const existing = await this.negotiationsRepository.findByIdIncludingDeleted(id);
    if (!existing) throw new NotFoundException('Negociação não encontrada');

    const restored = await this.negotiationsRepository.restore(id);
    return toNegotiationResponse(restored);
  }
}
