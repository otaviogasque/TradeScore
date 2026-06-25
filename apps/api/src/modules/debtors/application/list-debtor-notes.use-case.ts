import { Injectable } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';

@Injectable()
export class ListDebtorNotesUseCase {
  constructor(private readonly repo: DebtorsRepository) {}

  execute(debtorId: string) {
    return this.repo.findNotesByDebtor(debtorId);
  }
}
