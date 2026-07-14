import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';

@Injectable()
export class GenerateCheckoutLinkUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(negotiationId: string) {
    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${negotiationId} não encontrada`);
    }

    const { token, expiresAt } = generateCheckoutLinkToken(negotiationId);
    const baseUrl = process.env.CHECKOUT_PUBLIC_URL ?? 'http://localhost:3002';
    const url = `${baseUrl}/sale/${negotiationId}?token=${token}`;

    return { url, expiresAt };
  }
}
