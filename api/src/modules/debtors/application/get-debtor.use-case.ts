import { Injectable, NotFoundException } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';

@Injectable()
export class GetDebtorUseCase {
    constructor(private readonly debtorsRepository: DebtorsRepository) { }

    async execute(id: string) {
        const debtor = await this.debtorsRepository.findById(id);
        if (!debtor) {
            throw new NotFoundException('Devedor não encontrado');
        }
        return debtor;
    }
}