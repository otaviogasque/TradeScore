import { Module } from '@nestjs/common';
import { CommissionsController } from './presentation/commissions.controller';
import { GetCommissionsUseCase } from './application/get-commissions.use-case';
import { ListCommissionRulesUseCase } from './application/list-commission-rules.use-case';
import { ListPaymentMethodsInUseUseCase } from './application/list-payment-methods-in-use.use-case';
import { UpsertCommissionRuleUseCase } from './application/update-commission-rate.use-case';
import { CommissionsRepository } from './infra/commissions.repository';

@Module({
  controllers: [CommissionsController],
  providers: [
    GetCommissionsUseCase,
    ListCommissionRulesUseCase,
    ListPaymentMethodsInUseUseCase,
    UpsertCommissionRuleUseCase,
    CommissionsRepository,
  ],
  exports: [CommissionsRepository],
})
export class CommissionsModule {}
