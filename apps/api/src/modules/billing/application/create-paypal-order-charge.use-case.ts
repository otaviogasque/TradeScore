import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { PaypalOrdersAdapter } from '../infra/paypal-orders.adapter';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';
import { mapPaypalErrorToHttpException } from '../../../infra/paypal/paypal-errors';
import { CreateGatewayChargeDto } from '../presentation/create-gateway-charge.dto';
import { gatewayEnv } from '../../../shared/utils/gateway-env';

// Cartão via PayPal à vista (Orders API) — modelo de redirecionamento hospedado,
// igual ao cartão Asaas: a Charge é criada e o link de pagamento já sai pronto (sem
// precisar de um passo posterior do cliente, diferente do fluxo pendente da Cielo).
//
// Diferença de ordem em relação ao Asaas: aqui a Charge PRECISA existir antes de
// chamar o PayPal, porque o return_url da order carrega o id da Charge (a página de
// retorno do PayPal usa esse id pra saber qual cobrança capturar). Por isso primeiro
// cria a Charge PENDING, depois cria a order, depois grava externalChargeId/checkoutUrl.
@Injectable()
export class CreatePaypalOrderChargeUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly chargesRepository: ChargesRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly paypalOrders: PaypalOrdersAdapter,
  ) {}

  // repeatIndex: ver CreatePixChargeUseCase.execute.
  async execute(dto: CreateGatewayChargeDto, options: { repeatIndex?: number } = {}) {
    const negotiation = await this.negotiationsRepository.findById(dto.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${dto.negotiationId} não encontrada`);
    }
    assertDiscountApproved(negotiation);
    assertCustomerNotBlacklisted(negotiation.customer, 'emitir cobrança');

    const idempotencyKey = createHash('sha256')
      .update(`${dto.negotiationId}:PAYPAL_ORDER:${dto.amount}:${dto.dueDate}${options.repeatIndex ? `:${options.repeatIndex}` : ''}`)
      .digest('hex');

    const existing = await this.chargesRepository.findActiveByIdempotencyKey(idempotencyKey);
    if (existing) return existing;

    const { charge } = await this.paymentsRepository.createWithCharge({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: dto.amount,
      gateway: 'PAYPAL',
      currency: dto.currency,
      totalAmountBrl: dto.amountBrl,
      charge: {
        method: 'CREDIT_CARD',
        amount: dto.amount,
        dueDate: new Date(dto.dueDate),
        gateway: 'PAYPAL',
        idempotencyKey,
        metadata: dto.description ? ({ description: dto.description } as Prisma.InputJsonValue) : undefined,
      },
      chargeEvents: ['CHARGE_CREATED'],
    });

    const { token } = generateCheckoutLinkToken(charge.id);
    const baseUrl = gatewayEnv('checkout', 'CHECKOUT_PUBLIC_URL') ?? 'http://localhost:3002';

    let result;
    try {
      result = await this.paypalOrders.createOrder({
        amount: dto.amount,
        currency: dto.currency,
        externalReference: idempotencyKey,
        description: dto.description,
        returnUrl: `${baseUrl}/charge/${charge.id}/paypal-return?t=${token}`,
        cancelUrl: `${baseUrl}/charge/${charge.id}?token=${token}`,
      });
    } catch (error) {
      // A Charge já existe (precisava existir antes da chamada) — se o PayPal
      // falhar aqui, ela não pode ficar PENDING pra sempre sem link nenhum.
      await this.chargesRepository.applyStatusFromGateway(
        charge.id,
        'FAILED',
        { error: String(error) } as Prisma.InputJsonValue,
      );
      throw mapPaypalErrorToHttpException(error);
    }

    return this.chargesRepository.setCheckoutInfo(charge.id, {
      externalChargeId: result.externalChargeId,
      checkoutUrl: result.checkoutUrl,
    });
  }
}
