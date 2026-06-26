import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse } from '../domain/negotiations.entity';

@Injectable()
export class ListNegotiationsUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(debtorId?: string, status?: string, createdById?: string) {
    const negotiations = await this.negotiationsRepository.findAll(debtorId, status, createdById);
    return negotiations.map(toNegotiationResponse);
  }
}
