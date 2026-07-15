import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { verifyCheckoutLinkToken } from '../domain/checkout-link-token';

// Camada fina de leitura pública sobre Payment/Charge — nunca cria, cancela ou altera
// nada. Expõe só o necessário para o cliente final concluir o pagamento já configurado
// pelo operador (sem PII completa do cliente, sem campos internos de gateway).
@Injectable()
export class GetPublicCheckoutUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly paymentsRepository: PaymentsRepository,
  ) {}

  async execute(negotiationId: string, token: string | undefined) {
    if (!verifyCheckoutLinkToken(negotiationId, token)) {
      throw new UnauthorizedException('Link de pagamento inválido ou expirado');
    }

    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${negotiationId} não encontrada`);
    }

    const payments = await this.paymentsRepository.findManyWithChargesByNegotiationId(negotiationId);

    return {
      negotiationId: negotiation.id,
      customerName: negotiation.customer.name,
      status: negotiation.status,
      totalAmount: negotiation.proposedAmount,
      payments: payments.map((payment) => ({
        id: payment.id,
        status: payment.status,
        totalAmount: payment.totalAmount,
        currency: payment.currency,
        charges: payment.charges.map((charge) => ({
          id: charge.id,
          method: charge.method,
          // Não sensível — só diz ao frontend qual UI renderizar (ex.: cartão via
          // Cielo é um formulário inline; via Asaas é um redirecionamento).
          gateway: charge.gateway,
          status: charge.status,
          amount: charge.amount,
          dueDate: charge.dueDate,
          pixCopyPaste: charge.pixCopyPaste,
          pixQrCode: charge.pixQrCode,
          boletoUrl: charge.boletoUrl,
          checkoutUrl: charge.checkoutUrl,
          // Só relevante para cartão via Cielo (definido pelo operador ao configurar a
          // cobrança) — o front usa isso pra mostrar "em Nx" no formulário de cartão.
          installments: (charge.metadata as { installments?: number } | null)?.installments ?? 1,
        })),
      })),
    };
  }
}
