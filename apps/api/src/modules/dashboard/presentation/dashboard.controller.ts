import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { GetDashboardStatsUseCase } from '../application/get-dashboard-stats.use-case';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly getDashboardStatsUseCase: GetDashboardStatsUseCase) {}

  @Get('stats')
  stats(
    @CurrentUser() user: { id: string; role: string },
    @Query('managerId') managerId?: string,
  ) {
    const createdById = user.role === 'OPERATOR' ? user.id : managerId;
    return this.getDashboardStatsUseCase.execute(createdById);
  }
}
