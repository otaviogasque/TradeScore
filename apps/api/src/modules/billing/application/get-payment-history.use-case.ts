import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentsRepository } from '../infra/payments.repository';
import { redactChargeMetadata } from '../domain/charge-rules';
import { sanitizeForLog } from '../../../shared/utils/sanitize-for-log';

@Injectable()
export class GetPaymentHistoryUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(paymentId: string) {
    const payment = await this.paymentsRepository.findWithHistory(paymentId);
    if (!payment) {
      throw new NotFoundException(`Pagamento com ID ${paymentId} não encontrado`);
    }
    return {
      ...payment,
      charges: payment.charges.map((charge) => ({ ...charge, metadata: redactChargeMetadata(charge.metadata) })),
      // events.payload guarda o corpo cru recebido do gateway (webhook/resposta de
      // API) — mesmo risco do Charge.raw sanitizado no adapter: nenhuma garantia
      // contratual de que o gateway nunca ecoe dado de cartão nesse payload.
      events: payment.events.map((event) => ({ ...event, payload: sanitizeForLog(event.payload) })),
    };
  }
}
