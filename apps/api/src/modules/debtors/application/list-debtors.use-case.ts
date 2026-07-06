import { Injectable } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';
import { toDebtorResponse } from '../domain/debtors.entity';

@Injectable()
export class ListDebtorsUseCase {
  constructor(private readonly debtorsRepository: DebtorsRepository) {}

  async execute(status?: string, search?: string, createdById?: string, page = 1, limit = 25) {
    const { data, total } = await this.debtorsRepository.findAll(status, search, createdById, page, limit);
    return {
      data: data.map(toDebtorResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
