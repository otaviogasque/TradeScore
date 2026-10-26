import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentsRepository as LegacyPaymentsRepository } from '../../payments/infra/payments.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { redactChargeMetadata } from '../domain/charge-rules';
import { CustomersRepository } from '../../customers/infra/customers.repository';

// Substitui o padrão que a tela de Links de Pagamento usava: 1 chamada de
// negociações + (1 chamada de links + 1 de charge-plans + 1 por Payment da
// negociação) POR negociação — um cliente com 15 negociações virava 60-100+
// requisições pra abrir uma tela. Aqui é sempre exatamente 3 consultas,
// não importa quantas negociações o cliente tenha.
// Parte em R$ de uma cobrança de pagamento estrangeiro: o equivalente do Payment
// rateado pelo valor da parcela. Nulo em reais ou sem equivalente gravado.
function chargeAmountBrl(
  payment: { currency: string; totalAmount: unknown; totalAmountBrl: unknown },
  charge: { amount: unknown },
): number | null {
  if (payment.currency === 'BRL' || payment.totalAmountBrl == null) return null;
  const total = Number(payment.totalAmount);
  if (!(total > 0)) return null;
  return Math.round(((Number(payment.totalAmountBrl) * Number(charge.amount)) / total) * 100) / 100;
}

@Injectable()
export class GetCustomerPaymentsOverviewUseCase {
  constructor(
    private readonly legacyPaymentsRepository: LegacyPaymentsRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly negotiationChargePlansRepository: NegotiationChargePlansRepository,
    private readonly customersRepository: CustomersRepository,
  ) {}

  /**
   * `createdById` vem preenchido só para OPERATOR e restringe a leitura à mesma
   * carteira do `GET /customers/:id`.
   *
   * Até 22/09/2026 esta rota era @Roles('ADMIN','DEV','MANAGER') e o operador
   * levava 403 — mesmo sendo ele quem emite a cobrança (`generate_links`). Ele
   * via o status uma vez, na resposta do POST, e depois ficava sem como
   * responder "o cliente pagou?" sem pedir a um gestor. Abrir a rota sem escopo
   * exporia a carteira inteira, então a resposta é escopo, não papel.
   */
  async execute(customerId: string, createdById?: string) {
    if (createdById) {
      const visivel = await this.customersRepository.findByIdScoped(customerId, createdById);
      // 404 e não 403: para quem está fora do escopo, o cliente não existe.
      if (!visivel) throw new NotFoundException('Cliente não encontrado');
    }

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
        // A moeda mora no Payment; sem ela a tela mostrava US$ 200 como R$ 200.
        currency: payment.currency,
        amountBrl: chargeAmountBrl(payment, charge),
      })),
    );

    return {
      links,
      charges,
      chargePlans: chargePlans.map((plan) => ({
        ...plan,
        totalValue: Number(plan.totalValue),
        totalValueBrl: plan.totalValueBrl != null ? Number(plan.totalValueBrl) : null,
      })),
    };
  }
}
