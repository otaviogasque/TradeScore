import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ChargesRepository } from '../infra/charges.repository';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { gatewayEnv } from '../../../shared/utils/gateway-env';

// Um link por cobrança, não por negociação — cada forma de pagamento configurada
// (PIX, boleto, cartão Asaas, cartão Cielo) tem seu próprio link público, mostrando
// só aquela cobrança. Não existe mais um link "geral" cobrindo a negociação toda.
@Injectable()
export class GenerateCheckoutLinkUseCase {
  constructor(private readonly chargesRepository: ChargesRepository) {}

  async execute(chargeId: string) {
    const charge = await this.chargesRepository.findByIdWithPaymentContext(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }

    // O link é público e sobrevive à sessão de quem o gerou, então as mesmas
    // travas da emissão valem aqui — senão bastava gerar o link antes de o
    // cliente entrar na blacklist (ou antes de o desconto voltar a PENDING) e
    // ele seguia pagável.
    assertDiscountApproved(charge.payment.negotiation);
    assertCustomerNotBlacklisted(charge.payment.customer, 'gerar link de pagamento');

    // Cielo recorrente MANUAL nunca é resolvida por link público (ver
    // SubmitPublicCieloCardPaymentUseCase) — gerar um link aqui criaria uma forma de
    // burlar a confirmação por comprovante.
    if ((charge.metadata as { manual?: boolean } | null)?.manual === true) {
      throw new ConflictException('Esta cobrança é recorrente manual — não tem link público.');
    }

    const { token, expiresAt } = generateCheckoutLinkToken(chargeId);
    const baseUrl = gatewayEnv('checkout', 'CHECKOUT_PUBLIC_URL') ?? 'http://localhost:3002';
    const url = `${baseUrl}/charge/${chargeId}?token=${token}`;

    return { url, expiresAt };
  }
}
