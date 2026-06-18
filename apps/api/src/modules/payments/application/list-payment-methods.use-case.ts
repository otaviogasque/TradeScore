import { Injectable } from '@nestjs/common';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';
import { toPaymentMethodResponse } from '../domain/payments.entity';

@Injectable()
export class ListPaymentMethodsUseCase {
  constructor(private readonly repo: PaymentMethodsRepository) {}

  async execute(onlyEnabled?: boolean) {
    const items = await this.repo.findAll(onlyEnabled);
    return items.map(toPaymentMethodResponse);
  }
}
