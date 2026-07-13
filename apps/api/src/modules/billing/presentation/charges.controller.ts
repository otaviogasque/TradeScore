import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateChargeUseCase } from '../application/create-charge.use-case';
import { CancelChargeUseCase } from '../application/cancel-charge.use-case';
import { GetChargeUseCase } from '../application/get-charge.use-case';
import { RegisterPaymentAttemptUseCase } from '../application/register-payment-attempt.use-case';
import { CreatePixChargeUseCase } from '../application/create-pix-charge.use-case';
import { CreateBoletoChargeUseCase } from '../application/create-boleto-charge.use-case';
import { CreateCardChargeUseCase } from '../application/create-card-charge.use-case';
import { RefreshChargeStatusUseCase } from '../application/refresh-charge-status.use-case';
import { CreateChargeDto } from './create-charge.dto';
import { RegisterPaymentAttemptDto } from './register-payment-attempt.dto';
import { CreateGatewayChargeDto } from './create-gateway-charge.dto';

@Controller('billing/charges')
export class ChargesController {
  constructor(
    private readonly createChargeUseCase: CreateChargeUseCase,
    private readonly cancelChargeUseCase: CancelChargeUseCase,
    private readonly getChargeUseCase: GetChargeUseCase,
    private readonly registerPaymentAttemptUseCase: RegisterPaymentAttemptUseCase,
    private readonly createPixChargeUseCase: CreatePixChargeUseCase,
    private readonly createBoletoChargeUseCase: CreateBoletoChargeUseCase,
    private readonly createCardChargeUseCase: CreateCardChargeUseCase,
    private readonly refreshChargeStatusUseCase: RefreshChargeStatusUseCase,
  ) {}

  @Post()
  @Roles('ADMIN', 'DEV')
  create(@Body() dto: CreateChargeDto) {
    return this.createChargeUseCase.execute(dto);
  }

  @Post('pix')
  @Roles('ADMIN', 'DEV')
  createPix(@Body() dto: CreateGatewayChargeDto) {
    return this.createPixChargeUseCase.execute(dto);
  }

  @Post('boleto')
  @Roles('ADMIN', 'DEV')
  createBoleto(@Body() dto: CreateGatewayChargeDto) {
    return this.createBoletoChargeUseCase.execute(dto);
  }

  @Post('card')
  @Roles('ADMIN', 'DEV')
  createCard(@Body() dto: CreateGatewayChargeDto) {
    return this.createCardChargeUseCase.execute(dto);
  }

  @Post(':id/cancel')
  @Roles('ADMIN', 'DEV')
  cancel(@Param('id') id: string) {
    return this.cancelChargeUseCase.execute(id);
  }

  @Post(':id/refresh')
  @Roles('ADMIN', 'DEV')
  refresh(@Param('id') id: string) {
    return this.refreshChargeStatusUseCase.execute(id);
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
