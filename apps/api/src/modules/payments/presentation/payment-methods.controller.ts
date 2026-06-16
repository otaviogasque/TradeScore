import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { ListPaymentMethodsUseCase } from '../application/list-payment-methods.use-case';
import { CreatePaymentMethodUseCase } from '../application/create-payment-method.use-case';
import { UpdatePaymentMethodUseCase } from '../application/update-payment-method.use-case';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';

@UseGuards(JwtAuthGuard)
@Controller('payment-methods')
export class PaymentMethodsController {
  constructor(
    private readonly listUseCase: ListPaymentMethodsUseCase,
    private readonly createUseCase: CreatePaymentMethodUseCase,
    private readonly updateUseCase: UpdatePaymentMethodUseCase,
    private readonly repo: PaymentMethodsRepository,
  ) {}

  @Get()
  list(@Query('enabled') enabled?: string) {
    return this.listUseCase.execute(enabled === 'true' ? true : undefined);
  }

  @Post()
  @Roles('ADMIN')
  create(@Body() body: any, @CurrentUser() user: { id: string }) {
    return this.createUseCase.execute({ ...body, createdById: user.id });
  }

  @Put(':id')
  @Roles('ADMIN')
  update(@Param('id') id: string, @Body() body: any) {
    return this.updateUseCase.execute(id, body);
  }

  @Delete(':id')
  @Roles('ADMIN')
  remove(@Param('id') id: string) {
    return this.repo.delete(id);
  }
}
