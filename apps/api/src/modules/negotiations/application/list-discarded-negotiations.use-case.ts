import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse } from '../domain/negotiations.entity';

@Injectable()
export class ListDiscardedNegotiationsUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(customerId?: string) {
    const negotiations = await this.negotiationsRepository.findAllDiscarded(customerId);
    return negotiations.map(toNegotiationResponse);
  }
}
