import { Injectable } from '@nestjs/common';
import { PaymentGateway, InstallmentDateRule } from '@prisma/client';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';
import { toPaymentMethodResponse } from '../domain/payments.entity';
import { BankDetailsGuardService } from './bank-details-guard.service';

@Injectable()
export class CreatePaymentMethodUseCase {
  constructor(
    private readonly repo: PaymentMethodsRepository,
    private readonly bankGuard: BankDetailsGuardService,
  ) {}

  async execute(data: {
    name: string;
    type: string;
    method: string;
    gateway?: PaymentGateway;
    enabled?: boolean;
    isInstantPayment?: boolean;
    maxInstallments?: number;
    minInstallmentValue?: number;
    exclusiveToCountry?: string;
    bankName?: string;
    bankAccount?: string;
    bankAgency?: string;
    pixKey?: string;
    externalAccount?: string;
    externalSubCategory?: string;
    externalTypePayment?: string;
    installmentDateRule?: InstallmentDateRule;
    createdById?: string;
  }) {
    // Cadastrar já com conta de destino também é dado bancário — mesma regra.
    const changes = await this.bankGuard.assertCanChange(data.createdById, null, data);
    const pm = await this.repo.create(data);
    if (data.createdById) await this.bankGuard.logChanges(data.createdById, pm, changes);
    return toPaymentMethodResponse(pm);
  }
}
