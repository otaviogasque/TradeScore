import { Injectable, NotFoundException } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';

@Injectable()
export class DeleteDebtorUseCase {
  constructor(private readonly debtorsRepository: DebtorsRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.debtorsRepository.findById(id);
    if (!existing) throw new NotFoundException('Devedor não encontrado');
    await this.debtorsRepository.softDelete(id);
  }
}
