import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class ListNegotiationNotesUseCase {
  constructor(private readonly repo: NegotiationsRepository) {}

  execute(negotiationId: string) {
    return this.repo.findNotesByNegotiationId(negotiationId);
  }
}
