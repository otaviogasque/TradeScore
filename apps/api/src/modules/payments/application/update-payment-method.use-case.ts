import { Injectable } from '@nestjs/common';
import { PaymentGateway, InstallmentDateRule } from '@prisma/client';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';
import { toPaymentMethodResponse } from '../domain/payments.entity';

@Injectable()
export class UpdatePaymentMethodUseCase {
  constructor(private readonly repo: PaymentMethodsRepository) {}

  async execute(id: string, data: Partial<{
    name: string;
    type: string;
    method: string;
    gateway: PaymentGateway;
    enabled: boolean;
    isInstantPayment: boolean;
    maxInstallments: number;
    minInstallmentValue: number;
    exclusiveToCountry: string;
    bankName: string;
    bankAccount: string;
    bankAgency: string;
    pixKey: string;
    externalAccount: string;
    externalSubCategory: string;
    externalTypePayment: string;
    installmentDateRule: InstallmentDateRule;
  }>) {
    const pm = await this.repo.update(id, data);
    return toPaymentMethodResponse(pm);
  }
}
