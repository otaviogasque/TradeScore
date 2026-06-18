import { Injectable } from '@nestjs/common';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';
import { toPaymentMethodResponse } from '../domain/payments.entity';

@Injectable()
export class UpdatePaymentMethodUseCase {
  constructor(private readonly repo: PaymentMethodsRepository) {}

  async execute(id: string, data: Partial<{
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
    const pm = await this.repo.update(id, data);
    return toPaymentMethodResponse(pm);
  }
}
