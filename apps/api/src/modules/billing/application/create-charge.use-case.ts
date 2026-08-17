import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentEventType } from '@prisma/client';
import { PaymentsRepository } from '../infra/payments.repository';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { CreateChargeDto } from '../presentation/create-charge.dto';

@Injectable()
export class CreateChargeUseCase {
  constructor(
    private readonly paymentsRepository: PaymentsRepository,
    private readonly negotiationsRepository: NegotiationsRepository,
  ) {}

  async execute(dto: CreateChargeDto) {
    const negotiation = await this.negotiationsRepository.findById(dto.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${dto.negotiationId} não encontrada`);
    }
    assertDiscountApproved(negotiation);
    // findById embute o cliente — o bloqueio vale mesmo para negociação criada
    // antes de o cliente entrar na blacklist.
    assertCustomerNotBlacklisted((negotiation as any).customer, 'emitir cobrança');

    const events: PaymentEventType[] = ['CHARGE_CREATED'];
    if (dto.method === 'PIX' && (dto.pixCopyPaste || dto.pixQrCode)) {
      events.push('PIX_GENERATED');
    }
    if (dto.method === 'BOLETO' && dto.boletoUrl) {
      events.push('BOLETO_GENERATED');
    }

    return this.paymentsRepository.createWithCharge({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: dto.amount,
      currency: dto.currency,
      gateway: dto.gateway,
      charge: {
        method: dto.method,
        amount: dto.amount,
        dueDate: new Date(dto.dueDate),
        gateway: dto.gateway,
        pixCopyPaste: dto.pixCopyPaste,
        pixQrCode: dto.pixQrCode,
        boletoUrl: dto.boletoUrl,
        checkoutUrl: dto.checkoutUrl,
        metadata: dto.metadata,
      },
      chargeEvents: events,
    });
  }
}
