import { Module } from '@nestjs/common';
import { FinancialTitlesController } from './presentation/financial-titles.controller';
import { CreateFinancialTitleUseCase } from './application/create-financial-title.use-case';
import { GetFinancialTitleUseCase } from './application/get-financial-title.use-case';
import { ListFinancialTitlesByCustomerUseCase } from './application/list-financial-titles-by-customer.use-case';
import { ListInstallmentsByTitleUseCase } from './application/list-installments-by-title.use-case';
import { UpdateFinancialTitleUseCase } from './application/update-financial-title.use-case';
import { DeleteFinancialTitleUseCase } from './application/delete-financial-title.use-case';
import { RestoreFinancialTitleUseCase } from './application/restore-financial-title.use-case';
import { ListDiscardedFinancialTitlesUseCase } from './application/list-discarded-financial-titles.use-case';
import { FinancialTitlesRepository } from './infra/financial-titles.repository';
import { CustomersModule } from '../customers/customers.module';

@Module({
  imports: [CustomersModule],
  controllers: [FinancialTitlesController],
  providers: [
    CreateFinancialTitleUseCase,
    GetFinancialTitleUseCase,
    ListFinancialTitlesByCustomerUseCase,
    ListInstallmentsByTitleUseCase,
    UpdateFinancialTitleUseCase,
    DeleteFinancialTitleUseCase,
    RestoreFinancialTitleUseCase,
    ListDiscardedFinancialTitlesUseCase,
    FinancialTitlesRepository,
  ],
  exports: [FinancialTitlesRepository],
})
export class FinancialTitlesModule {}
