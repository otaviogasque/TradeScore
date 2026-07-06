import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class DeleteNegotiationNoteUseCase {
  constructor(private readonly repo: NegotiationsRepository) {}

  async execute(noteId: string, requesterId: string, requesterRole: string) {
    const note = await this.repo.findNoteById(noteId);
    if (!note) throw new NotFoundException('Nota não encontrada');

    // Only ADMIN and DEV can delete anyone's notes.
    // MANAGER and OPERATOR can only delete their own notes — prevents covering audit trails.
    const canDeleteAny = requesterRole === 'ADMIN' || requesterRole === 'DEV';
    if (!canDeleteAny && note.userId !== requesterId) {
      throw new ForbiddenException('Você não tem permissão para deletar esta nota');
    }

    await this.repo.deleteNote(noteId);
  }
}
