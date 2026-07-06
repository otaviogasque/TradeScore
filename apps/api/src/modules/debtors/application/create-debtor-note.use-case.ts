import { Injectable, NotFoundException } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';
import { CreateDebtorNoteDto } from '../presentation/create-debtor-note.dto';

@Injectable()
export class CreateDebtorNoteUseCase {
  constructor(private readonly repo: DebtorsRepository) {}

  async execute(debtorId: string, userId: string, dto: CreateDebtorNoteDto) {
    const debtor = await this.repo.findById(debtorId);
    if (!debtor) throw new NotFoundException('Devedor não encontrado');
    return this.repo.createNote({ debtorId, userId, content: dto.content });
  }
}
