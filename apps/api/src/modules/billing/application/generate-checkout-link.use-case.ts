import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ChargesRepository } from '../infra/charges.repository';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';

// Um link por cobrança, não por negociação — cada forma de pagamento configurada
// (PIX, boleto, cartão Asaas, cartão Cielo) tem seu próprio link público, mostrando
// só aquela cobrança. Não existe mais um link "geral" cobrindo a negociação toda.
@Injectable()
export class GenerateCheckoutLinkUseCase {
  constructor(private readonly chargesRepository: ChargesRepository) {}

  async execute(chargeId: string) {
    const charge = await this.chargesRepository.findById(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }

    // Cielo recorrente MANUAL nunca é resolvida por link público (ver
    // SubmitPublicCieloCardPaymentUseCase) — gerar um link aqui criaria uma forma de
    // burlar a confirmação por comprovante.
    if ((charge.metadata as { manual?: boolean } | null)?.manual === true) {
      throw new ConflictException('Esta cobrança é recorrente manual — não tem link público.');
    }

    const { token, expiresAt } = generateCheckoutLinkToken(chargeId);
    const baseUrl = process.env.CHECKOUT_PUBLIC_URL_SANDBOX ?? 'http://localhost:3002';
    const url = `${baseUrl}/charge/${chargeId}?token=${token}`;

    return { url, expiresAt };
  }
}
