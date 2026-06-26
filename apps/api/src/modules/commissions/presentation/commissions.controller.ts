import { Body, Controller, Get, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { GetCommissionsUseCase } from '../application/get-commissions.use-case';
import { UpdateCommissionRateUseCase } from '../application/update-commission-rate.use-case';
import { UpdateCommissionRateDto } from './update-commission-rate.dto';

@UseGuards(JwtAuthGuard)
@Controller('commissions')
export class CommissionsController {
  constructor(
    private readonly getCommissionsUseCase: GetCommissionsUseCase,
    private readonly updateRateUseCase: UpdateCommissionRateUseCase,
  ) {}

  @Get()
  list(
    @CurrentUser() user: { id: string; role: string },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('userId') userId?: string,
  ) {
    // Operators can only see their own commissions
    const effectiveUserId = user.role === 'OPERATOR' ? user.id : userId;
    return this.getCommissionsUseCase.execute(startDate, endDate, effectiveUserId);
  }

  @Put('rate')
  @Roles('ADMIN')
  updateRate(@Body() dto: UpdateCommissionRateDto) {
    return this.updateRateUseCase.execute(dto.userId, dto.rate);
  }
}
