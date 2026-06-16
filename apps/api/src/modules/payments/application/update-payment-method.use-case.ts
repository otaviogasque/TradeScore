import { Injectable } from '@nestjs/common';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';

@Injectable()
export class UpdatePaymentMethodUseCase {
  constructor(private readonly repo: PaymentMethodsRepository) {}

  execute(id: string, data: Partial<{
    name: string;
    type: string;
    method: string;
    enabled: boolean;
    isInstantPayment: boolean;
    maxInstallments: number;
    minInstallmentValue: number;
    exclusiveToCountry: string;
    bankName: string;
    bankAccount: string;
    bankAgency: string;
    pixKey: string;
  }>) {
    return this.repo.update(id, data);
  }
}
