import { Injectable, NotFoundException } from '@nestjs/common';
import { ChargesRepository } from '../infra/charges.repository';
import { redactChargeMetadata } from '../domain/charge-rules';

@Injectable()
export class GetChargeUseCase {
  constructor(private readonly chargesRepository: ChargesRepository) {}

  async execute(chargeId: string) {
    const charge = await this.chargesRepository.findById(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }
    return { ...charge, metadata: redactChargeMetadata(charge.metadata) };
  }
}
