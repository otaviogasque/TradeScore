import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';
import { toPaymentMethodResponse } from '../domain/payments.entity';
import { BankDetails } from '../domain/bank-details';
import { BankDetailsGuardService } from './bank-details-guard.service';

/**
 * Altera só os dados bancários de uma forma de pagamento — rota própria porque
 * quem pode (o líder da Cobrança, papel MANAGER) não edita o resto do cadastro.
 */
@Injectable()
export class UpdatePaymentMethodBankDetailsUseCase {
  constructor(
    private readonly repo: PaymentMethodsRepository,
    private readonly guard: BankDetailsGuardService,
  ) {}

  async execute(id: string, data: BankDetails, actorId: string) {
    const atual = await this.repo.findById(id);
    if (!atual) throw new NotFoundException('Forma de pagamento não encontrada');

    const changes = await this.guard.assertCanChange(actorId, atual, data);
    if (changes.length === 0) return toPaymentMethodResponse(atual);

    // String vazia apaga o campo.
    const patch = Object.fromEntries(changes.map((c) => [c.field, c.to || null]));
    const pm = await this.repo.update(id, patch);
    await this.guard.logChanges(actorId, atual, changes);
    return toPaymentMethodResponse(pm);
  }
}
