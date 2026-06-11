import { Module } from '@nestjs/common';
import { DebtorsController } from './presentation/debtors.controller';
import { CreateDebtorUseCase } from './application/create-debtor.use-case';
import { ListDebtorsUseCase } from './application/list-debtors.use-case';
import { GetDebtorUseCase } from './application/get-debtor.use-case';
import { UpdateDebtorUseCase } from './application/update-debtor.use-case';
import { DebtorsRepository } from './infra/debtors.repository';

@Module({
    controllers: [DebtorsController],
    providers: [
        CreateDebtorUseCase,
        ListDebtorsUseCase,
        GetDebtorUseCase,
        UpdateDebtorUseCase,
        DebtorsRepository,
    ],
    exports: [DebtorsRepository],
})
export class DebtorsModule { }