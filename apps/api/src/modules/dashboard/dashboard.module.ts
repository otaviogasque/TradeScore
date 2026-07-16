import { Module } from '@nestjs/common';
import { DashboardController } from './presentation/dashboard.controller';
import { GetDashboardStatsUseCase } from './application/get-dashboard-stats.use-case';
import { CustomersModule } from '../customers/customers.module';
import { NegotiationsModule } from '../negotiations/negotiations.module';

@Module({
  imports: [CustomersModule, NegotiationsModule],
  controllers: [DashboardController],
  providers: [GetDashboardStatsUseCase],
})
export class DashboardModule {}
