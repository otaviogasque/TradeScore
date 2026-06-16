import { Injectable } from '@nestjs/common';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';

@Injectable()
export class CreatePaymentMethodUseCase {
  constructor(private readonly repo: PaymentMethodsRepository) {}

  execute(data: {
    name: string;
    type: string;
    method: string;
    enabled?: boolean;
    isInstantPayment?: boolean;
    maxInstallments?: number;
    minInstallmentValue?: number;
    exclusiveToCountry?: string;
    bankName?: string;
    bankAccount?: string;
    bankAgency?: string;
    pixKey?: string;
    createdById?: string;
  }) {
    return this.repo.create(data);
  }
}
