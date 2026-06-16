import { Injectable } from '@nestjs/common';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';

@Injectable()
export class ListPaymentMethodsUseCase {
  constructor(private readonly repo: PaymentMethodsRepository) {}

  execute(onlyEnabled?: boolean) {
    return this.repo.findAll(onlyEnabled);
  }
}
