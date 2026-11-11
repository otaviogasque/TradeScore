import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloAdapter } from '../infra/cielo.adapter';
import { verifyCheckoutLinkToken } from '../domain/checkout-link-token';
import { mapCieloErrorToHttpException } from '../../../infra/cielo/cielo-errors';
import { CieloCardDataDto } from '../presentation/create-cielo-card-charge.dto';
import {
  PUBLIC_CARD_ATTEMPTS_MAX,
  PUBLIC_CARD_ATTEMPTS_WINDOW_MS,
  PUBLIC_CARD_ATTEMPT_IN_PROGRESS,
  attemptStatusForCardResult,
} from '../domain/public-card-attempt-rules';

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

    // Cielo recorrente MANUAL (ver CreateCieloRecurringChargeUseCase): o cartão é
    // cobrado pelo operador fora do sistema, nunca pelo cliente final preenchendo
    // este link — sem isso, um link público vazado tokenizaria/cobraria online uma
    // cobrança que deveria só ser confirmada depois via comprovante validado.
    if ((charge.metadata as { manual?: boolean } | null)?.manual === true) {
      throw new ConflictException('Esta cobrança é recorrente manual — não é resolvida por link público.');
    }

    const externalReference =
      charge.idempotencyKey ??
      createHash('sha256').update(`${chargeId}:CIELO_CREDIT_CARD`).digest('hex');

    // Parcelas já foram decididas pelo operador ao configurar a cobrança (ver
    // CreatePendingCieloCardChargeUseCase) — o cliente final nunca escolhe aqui.
    const installments = (charge.metadata as { installments?: number } | null)?.installments ?? 1;

    // 1º ciclo de uma cobrança recorrente (ver CreateCieloRecurringChargeUseCase) —
    // pede tokenização do cartão pra poder recobrar os ciclos seguintes sozinho
    // (ProcessCieloRecurringChargesUseCase), sem o cliente preencher o cartão de
    // novo. Nunca acontece no parcelado normal (metadata sem totalCycles).
    const metadata = charge.metadata as { totalCycles?: number } | null;
    const isRecurringFirstCycle = metadata?.totalCycles !== undefined;

    // Por último entre as checagens: link inválido ou cobrança fora de estado
    // não gasta cota (nem grava linha). Ver public-card-attempt-rules.ts.
    const attemptId = await this.chargesRepository.reservePublicCardAttempt(charge.id, {
      max: PUBLIC_CARD_ATTEMPTS_MAX,
      windowMs: PUBLIC_CARD_ATTEMPTS_WINDOW_MS,
      inProgressCode: PUBLIC_CARD_ATTEMPT_IN_PROGRESS,
    });
    if (!attemptId) {
      throw new HttpException(
        'Muitas tentativas de pagamento neste link. Aguarde e tente de novo mais tarde, ou fale com o seu atendente.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    let result;
    try {
      result = await this.cielo.createCardCharge({
        customer: { name: charge.payment.customer.name, email: charge.payment.customer.email },
        amount: Number(charge.amount),
        externalReference,
        installments,
        card,
        saveCard: isRecurringFirstCycle,
      });
    } catch (error) {
      const httpError = mapCieloErrorToHttpException(error);
      // Registro best-effort: falhar aqui não pode trocar o erro que o cliente vê.
      await this.chargesRepository
        .finishPublicCardAttempt(attemptId, {
          status: 'ERROR',
          // Só a mensagem já tratada (genérica) de um HttpException; erro
          // desconhecido fica sem texto — pode carregar qualquer coisa.
          ...(httpError instanceof HttpException
            ? { errorCode: String(httpError.getStatus()), errorMessage: httpError.message }
            : { errorCode: 'UNKNOWN' }),
        })
        .catch(() => undefined);
      throw httpError;
    }

    await this.chargesRepository
      .finishPublicCardAttempt(attemptId, { status: attemptStatusForCardResult(result.status) })
      .catch(() => undefined);

    const updated = await this.chargesRepository.resolveWithGatewayResult(charge.id, {
      externalChargeId: result.externalChargeId,
      status: result.status,
      raw: result.raw as Prisma.InputJsonValue,
    });

    // Sem o token os ciclos seguintes nunca vão aparecer como "vencidos" pro
    // scheduler (findDueCieloRecurringCharges só pega charge com cardToken) — ficam
    // PENDING parados, visíveis na Gestão de Cobranças pra alguém agir manualmente.
    if (isRecurringFirstCycle && result.cardToken && charge.negotiationChargePlanId) {
      await this.chargesRepository.linkCieloRecurringToken(
        charge.negotiationChargePlanId,
        result.cardToken,
        charge.id,
      );
    }

    // Resposta pública mínima — nunca o objeto interno completo.
    return {
      id: updated.id,
      method: updated.method,
      status: updated.status,
      amount: updated.amount,
    };
  }
}
