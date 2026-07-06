import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class CreateNegotiationNoteUseCase {
  constructor(private readonly repo: NegotiationsRepository) {}

  execute(negotiationId: string, userId: string, content: string) {
    return this.repo.createNote(negotiationId, userId, content);
  }
}
