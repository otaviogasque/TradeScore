import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloAdapter } from '../infra/cielo.adapter';
import { verifyCheckoutLinkToken } from '../domain/checkout-link-token';
import { mapCieloErrorToHttpException } from '../../../infra/cielo/cielo-errors';
import { CieloCardDataDto } from '../presentation/create-cielo-card-charge.dto';

// Não cria uma Charge nova — resolve a que o operador já configurou de antemão
// (CreatePendingCieloCardChargeUseCase, mesmo modelo do cartão Asaas: o operador
// escolhe o método/valor e o cliente só conclui pelo link). O token já identifica a
// cobrança exata (um link por cobrança) — não precisa mais procurar entre todas as
// cobranças da negociação.
const RESOLVABLE_STATUSES = ['PENDING', 'FAILED'];

@Injectable()
export class SubmitPublicCieloCardPaymentUseCase {
  constructor(
    private readonly chargesRepository: ChargesRepository,
    private readonly cielo: CieloAdapter,
  ) {}

  async execute(chargeId: string, token: string | undefined, card: CieloCardDataDto) {
    if (!verifyCheckoutLinkToken(chargeId, token)) {
      throw new UnauthorizedException('Link de pagamento inválido ou expirado');
    }

    const charge = await this.chargesRepository.findByIdWithCustomer(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }

    if (charge.method !== 'CREDIT_CARD' || charge.gateway !== 'CIELO' || !RESOLVABLE_STATUSES.includes(charge.status)) {
      throw new ConflictException('Esta cobrança não está disponível para pagamento com cartão (Cielo).');
    }

    const externalReference =
      charge.idempotencyKey ??
      createHash('sha256').update(`${chargeId}:CIELO_CREDIT_CARD`).digest('hex');

    // Parcelas já foram decididas pelo operador ao configurar a cobrança (ver
    // CreatePendingCieloCardChargeUseCase) — o cliente final nunca escolhe aqui.
    const installments = (charge.metadata as { installments?: number } | null)?.installments ?? 1;

    let result;
    try {
      result = await this.cielo.createCardCharge({
        customer: { name: charge.payment.customer.name, email: charge.payment.customer.email },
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
