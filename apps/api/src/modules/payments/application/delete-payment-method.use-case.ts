import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentMethodsRepository } from '../infra/payment-methods.repository';

@Injectable()
export class DeletePaymentMethodUseCase {
  constructor(private readonly repo: PaymentMethodsRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.repo.findById(id);
    if (!existing) throw new NotFoundException('Forma de pagamento não encontrada');
    await this.repo.delete(id);
  }
}
