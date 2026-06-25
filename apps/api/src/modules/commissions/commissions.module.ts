import { Module } from '@nestjs/common';
import { CommissionsController } from './presentation/commissions.controller';
import { GetCommissionsUseCase } from './application/get-commissions.use-case';
import { UpdateCommissionRateUseCase } from './application/update-commission-rate.use-case';
import { CommissionsRepository } from './infra/commissions.repository';

@Module({
  controllers: [CommissionsController],
  providers: [GetCommissionsUseCase, UpdateCommissionRateUseCase, CommissionsRepository],
  exports: [CommissionsRepository],
})
export class CommissionsModule {}
