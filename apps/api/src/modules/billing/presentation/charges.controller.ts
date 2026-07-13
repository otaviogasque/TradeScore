import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateChargeUseCase } from '../application/create-charge.use-case';
import { CancelChargeUseCase } from '../application/cancel-charge.use-case';
import { GetChargeUseCase } from '../application/get-charge.use-case';
import { RegisterPaymentAttemptUseCase } from '../application/register-payment-attempt.use-case';
import { CreateChargeDto } from './create-charge.dto';
import { RegisterPaymentAttemptDto } from './register-payment-attempt.dto';

@Controller('billing/charges')
export class ChargesController {
  constructor(
    private readonly createChargeUseCase: CreateChargeUseCase,
    private readonly cancelChargeUseCase: CancelChargeUseCase,
    private readonly getChargeUseCase: GetChargeUseCase,
    private readonly registerPaymentAttemptUseCase: RegisterPaymentAttemptUseCase,
  ) {}

  @Post()
  @Roles('ADMIN', 'DEV')
  create(@Body() dto: CreateChargeDto) {
    return this.createChargeUseCase.execute(dto);
  }

  @Post(':id/cancel')
  @Roles('ADMIN', 'DEV')
  cancel(@Param('id') id: string) {
    return this.cancelChargeUseCase.execute(id);
  }

  @Get(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  get(@Param('id') id: string) {
    return this.getChargeUseCase.execute(id);
  }

  @Post(':id/attempts')
  @Roles('ADMIN', 'DEV')
  registerAttempt(@Param('id') id: string, @Body() dto: RegisterPaymentAttemptDto) {
    return this.registerPaymentAttemptUseCase.execute(id, dto);
  }
}
