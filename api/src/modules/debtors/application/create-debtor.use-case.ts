import { Injectable } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';
import { CreateDebtorDto } from '../presentation/debtors.dto';

@Injectable()
export class CreateDebtorUseCase {
    constructor(private readonly debtorsRepository: DebtorsRepository) { }

    async execute(dto: CreateDebtorDto) {
        return this.debtorsRepository.create(dto);
    }
}