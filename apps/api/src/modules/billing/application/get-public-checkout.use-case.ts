import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ChargesRepository } from '../infra/charges.repository';
import { verifyCheckoutLinkToken } from '../domain/checkout-link-token';

// Camada fina de leitura pública sobre uma única Charge — nunca cria, cancela ou
// altera nada. Expõe só o necessário para o cliente final concluir ESSA cobrança
// específica (sem PII completa do cliente, sem campos internos de gateway). Cada
// forma de pagamento configurada na negociação tem seu próprio link/página, nunca
// uma lista com todas as cobranças juntas.
@Injectable()
export class GetPublicCheckoutUseCase {
  constructor(private readonly chargesRepository: ChargesRepository) {}

  async execute(chargeId: string, token: string | undefined) {
    if (!verifyCheckoutLinkToken(chargeId, token)) {
      throw new UnauthorizedException('Link de pagamento inválido ou expirado');
    }

    const charge = await this.chargesRepository.findByIdWithCustomer(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }

    return {
      customerName: charge.payment.customer.name,
      charge: {
        id: charge.id,
        method: charge.method,
        // Não sensível — só diz ao frontend qual UI renderizar (ex.: cartão via
        // Cielo é um formulário inline; via Asaas é um redirecionamento).
        gateway: charge.gateway,
        status: charge.status,
        amount: charge.amount,
        // Moeda do link (PayPal em USD/EUR/GBP) — sem ela o checkout mostrava o
        // valor em dólar com símbolo de real.
        currency: charge.payment.currency,
        dueDate: charge.dueDate,
        pixCopyPaste: charge.pixCopyPaste,
        pixQrCode: charge.pixQrCode,
        boletoUrl: charge.boletoUrl,
        checkoutUrl: charge.checkoutUrl,
        // Só relevante para cartão via Cielo (definido pelo operador ao configurar a
        // cobrança) — o front usa isso pra mostrar "em Nx" no formulário de cartão.
        installments: (charge.metadata as { installments?: number } | null)?.installments ?? 1,
      },
    };
  }
}
