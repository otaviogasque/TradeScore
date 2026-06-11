import { Injectable } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';

@Injectable()
export class ListDebtorsUseCase {
    constructor(private readonly debtorsRepository: DebtorsRepository) { }

    async execute(filters?: { status?: string; search?: string }) {
        return this.debtorsRepository.findAll(filters);
    }
}