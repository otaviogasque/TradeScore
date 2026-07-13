import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ChargesRepository } from '../infra/charges.repository';
import { canCancelCharge } from '../domain/charge-rules';

@Injectable()
export class CancelChargeUseCase {
  constructor(private readonly chargesRepository: ChargesRepository) {}

  async execute(chargeId: string) {
    const charge = await this.chargesRepository.findById(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }
    if (!canCancelCharge(charge.status)) {
      throw new ConflictException('Esta cobrança não pode mais ser cancelada.');
    }
    return this.chargesRepository.cancel(chargeId);
  }
}
