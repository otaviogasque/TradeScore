import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import { PaypalOrdersAdapter } from '../infra/paypal-orders.adapter';
import { verifyCheckoutLinkToken } from '../domain/checkout-link-token';
import { mapPaypalErrorToHttpException } from '../../../infra/paypal/paypal-errors';

// Chamado pela página pública quando o cliente volta do PayPal após aprovar a order
// (return_url) — captura o pagamento de verdade e resolve a MESMA Charge (nunca cria
// uma nova). Só a etapa de aprovação acontece no site do PayPal; a captura em si
// precisa dessa chamada de volta pro TradeScore.
const CAPTURABLE_STATUSES = ['PENDING', 'PROCESSING'];

@Injectable()
export class CapturePaypalOrderChargeUseCase {
  constructor(
    private readonly chargesRepository: ChargesRepository,
    private readonly paypalOrders: PaypalOrdersAdapter,
  ) {}

  async execute(chargeId: string, token: string | undefined) {
    if (!verifyCheckoutLinkToken(chargeId, token)) {
      throw new UnauthorizedException('Link de pagamento inválido ou expirado');
    }

    const charge = await this.chargesRepository.findById(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }

    if (
      charge.method !== 'CREDIT_CARD' ||
      charge.gateway !== 'PAYPAL' ||
      !charge.externalChargeId ||
      !CAPTURABLE_STATUSES.includes(charge.status)
    ) {
      throw new ConflictException('Esta cobrança não está disponível para captura via PayPal.');
    }

    let result;
    try {
      result = await this.paypalOrders.captureOrder(charge.externalChargeId);
    } catch (error) {
      throw mapPaypalErrorToHttpException(error);
    }

    const updated = await this.chargesRepository.applyStatusFromGateway(
      charge.id,
      result.status,
      result.raw as Prisma.InputJsonValue,
    );

    return {
      id: updated.id,
      method: updated.method,
      status: updated.status,
      amount: updated.amount,
    };
  }
}
