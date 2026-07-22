import { Injectable } from '@nestjs/common';
import { PaymentsRepository as LegacyPaymentsRepository } from '../../payments/infra/payments.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { redactChargeMetadata } from '../domain/charge-rules';

// Substitui o padrão que a tela de Links de Pagamento usava: 1 chamada de
// negociações + (1 chamada de links + 1 de charge-plans + 1 por Payment da
// negociação) POR negociação — um cliente com 15 negociações virava 60-100+
// requisições pra abrir uma tela. Aqui é sempre exatamente 3 consultas,
// não importa quantas negociações o cliente tenha.
@Injectable()
export class GetCustomerPaymentsOverviewUseCase {
  constructor(
    private readonly legacyPaymentsRepository: LegacyPaymentsRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly negotiationChargePlansRepository: NegotiationChargePlansRepository,
  ) {}

  async execute(customerId: string) {
    const [links, payments, chargePlans] = await Promise.all([
      this.legacyPaymentsRepository.findAll(customerId),
      this.paymentsRepository.findManyWithHistoryByCustomerId(customerId),
      this.negotiationChargePlansRepository.findAllByCustomerId(customerId),
    ]);

    const charges = payments.flatMap((payment) =>
      payment.charges.map((charge) => ({
        ...charge,
        metadata: redactChargeMetadata(charge.metadata),
        negotiationId: payment.negotiationId,
      })),
    );

    return {
      links,
      charges,
      chargePlans: chargePlans.map((plan) => ({ ...plan, totalValue: Number(plan.totalValue) })),
    };
  }
}
