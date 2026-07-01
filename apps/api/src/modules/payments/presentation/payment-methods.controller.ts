import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { ListPaymentMethodsUseCase } from '../application/list-payment-methods.use-case';
import { CreatePaymentMethodUseCase } from '../application/create-payment-method.use-case';
import { UpdatePaymentMethodUseCase } from '../application/update-payment-method.use-case';
import { DeletePaymentMethodUseCase } from '../application/delete-payment-method.use-case';
import { CreatePaymentMethodDto } from './create-payment-method.dto';
import { UpdatePaymentMethodDto } from './update-payment-method.dto';

@Controller('payment-methods')
export class PaymentMethodsController {
  constructor(
    private readonly listUseCase: ListPaymentMethodsUseCase,
    private readonly createUseCase: CreatePaymentMethodUseCase,
    private readonly updateUseCase: UpdatePaymentMethodUseCase,
    private readonly deleteUseCase: DeletePaymentMethodUseCase,
  ) {}

  @Get()
  list(@Query('enabled') enabled?: string) {
    return this.listUseCase.execute(enabled === 'true' ? true : undefined);
  }

  @Post()
  @Roles('ADMIN', 'DEV')
  create(@Body() dto: CreatePaymentMethodDto, @CurrentUser() user: { id: string }) {
    return this.createUseCase.execute({ ...dto, createdById: user.id });
  }

  @Put(':id')
  @Roles('ADMIN', 'DEV')
  update(@Param('id') id: string, @Body() dto: UpdatePaymentMethodDto) {
    return this.updateUseCase.execute(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'DEV')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteUseCase.execute(id);
  }
}
