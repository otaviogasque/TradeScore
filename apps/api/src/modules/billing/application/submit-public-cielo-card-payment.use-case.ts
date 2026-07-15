import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloAdapter } from '../infra/cielo.adapter';
import { verifyCheckoutLinkToken } from '../domain/checkout-link-token';
import { mapCieloErrorToHttpException } from '../../../infra/cielo/cielo-errors';
import { CieloCardDataDto } from '../presentation/create-cielo-card-charge.dto';

// Não cria uma Charge nova — resolve a que o operador já configurou de antemão
// (CreatePendingCieloCardChargeUseCase, mesmo modelo do cartão Asaas: o operador
// escolhe o método/valor e o cliente só conclui pelo link). Se não houver nenhuma
// cobrança de cartão via Cielo aguardando esta negociação, não há o que preencher —
// mesma regra de "só mostra/permite o que já foi habilitado" das outras formas de
// pagamento no checkout público.
const RESOLVABLE_STATUSES = ['PENDING', 'FAILED'];

@Injectable()
export class SubmitPublicCieloCardPaymentUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly chargesRepository: ChargesRepository,
    private readonly cielo: CieloAdapter,
  ) {}

  async execute(negotiationId: string, token: string | undefined, card: CieloCardDataDto) {
    if (!verifyCheckoutLinkToken(negotiationId, token)) {
      throw new UnauthorizedException('Link de pagamento inválido ou expirado');
    }

    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${negotiationId} não encontrada`);
    }

    const payments = await this.paymentsRepository.findManyWithChargesByNegotiationId(negotiationId);
    const charge = payments
      .flatMap((payment) => payment.charges)
      .find((c) => c.method === 'CREDIT_CARD' && c.gateway === 'CIELO' && RESOLVABLE_STATUSES.includes(c.status));

    if (!charge) {
      throw new ConflictException('Não há cobrança de cartão (Cielo) aguardando pagamento nesta negociação.');
    }

    const externalReference =
      charge.idempotencyKey ??
      createHash('sha256').update(`${negotiationId}:CIELO_CREDIT_CARD:${charge.id}`).digest('hex');

    // Parcelas já foram decididas pelo operador ao configurar a cobrança (ver
    // CreatePendingCieloCardChargeUseCase) — o cliente final nunca escolhe aqui.
    const installments = (charge.metadata as { installments?: number } | null)?.installments ?? 1;

    let result;
    try {
      result = await this.cielo.createCardCharge({
        customer: { name: negotiation.customer.name, email: negotiation.customer.email },
        amount: Number(charge.amount),
        externalReference,
        installments,
        card,
      });
    } catch (error) {
      throw mapCieloErrorToHttpException(error);
    }

    const updated = await this.chargesRepository.resolveWithGatewayResult(charge.id, {
      externalChargeId: result.externalChargeId,
      status: result.status,
      raw: result.raw as Prisma.InputJsonValue,
    });

    // Resposta pública mínima — nunca o objeto interno completo.
    return {
      id: updated.id,
      method: updated.method,
      status: updated.status,
      amount: updated.amount,
    };
  }
}
