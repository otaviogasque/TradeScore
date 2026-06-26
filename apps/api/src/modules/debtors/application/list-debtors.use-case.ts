import { Injectable } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';
import { toDebtorResponse } from '../domain/debtors.entity';

@Injectable()
export class ListDebtorsUseCase {
  constructor(private readonly debtorsRepository: DebtorsRepository) {}

  async execute(status?: string, search?: string, createdById?: string) {
    const debtors = await this.debtorsRepository.findAll(status, search, createdById);
    return debtors.map(toDebtorResponse);
  }
}
