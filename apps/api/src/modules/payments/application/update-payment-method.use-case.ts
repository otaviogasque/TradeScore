import { Injectable } from '@nestjs/common';
import { PaymentGateway, InstallmentDateRule } from '@prisma/client';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';
import { toPaymentMethodResponse } from '../domain/payments.entity';
import { BankDetailsGuardService } from './bank-details-guard.service';

@Injectable()
export class UpdatePaymentMethodUseCase {
  constructor(
    private readonly repo: PaymentMethodsRepository,
    private readonly bankGuard: BankDetailsGuardService,
  ) {}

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
  }>, actorId?: string) {
    // Dados bancários: só o líder da Cobrança muda (ver bank-details.ts). O
    // formulário reenvia os campos inalterados — só a MUDANÇA é barrada.
    const atual = await this.repo.findById(id);
    const changes = await this.bankGuard.assertCanChange(actorId, atual, data);
    const pm = await this.repo.update(id, data);
    if (actorId && atual) await this.bankGuard.logChanges(actorId, atual, changes);
    return toPaymentMethodResponse(pm);
  }
}
