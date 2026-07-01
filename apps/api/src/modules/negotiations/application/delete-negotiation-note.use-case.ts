import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class DeleteNegotiationNoteUseCase {
  constructor(private readonly repo: NegotiationsRepository) {}

  execute(noteId: string) {
    return this.repo.deleteNote(noteId);
  }
}
