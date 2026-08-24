import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ChargesRepository } from '../infra/charges.repository';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { ReceiptsRepository } from '../../receipts/infra/receipts.repository';
import { isManuallyConfirmableCharge } from '../domain/charge-rules';

// Equivalente ao botão "Finalizar" do sistema antigo (ver sale-payment-table-finished.tsx
// legado): confirma manualmente uma Charge gateway=MANUAL — ou uma Cielo recorrente
// MANUAL (metadata.manual=true, ver CreateCieloRecurringChargeUseCase), que segue a
// mesma regra mas preserva gateway=CIELO — depois que o comprovante (módulo receipts,
// upload feito na negociação) foi validado por um ADMIN/MANAGER — nunca antes disso,
// senão a confirmação vira só a palavra de quem clicou, sem nenhuma evidência.
@Injectable()
export class ConfirmManualChargeUseCase {
  constructor(
    private readonly chargesRepository: ChargesRepository,
    private readonly negotiationChargePlansRepository: NegotiationChargePlansRepository,
    private readonly receiptsRepository: ReceiptsRepository,
  ) {}

  async execute(chargeId: string, confirmedByUserId: string) {
    const charge = await this.chargesRepository.findById(chargeId);
    if (!charge) {
      throw new NotFoundException(`Cobrança com ID ${chargeId} não encontrada`);
    }
    if (!isManuallyConfirmableCharge(charge)) {
      throw new ConflictException('Esta cobrança não é manual — não pode ser confirmada por este fluxo.');
    }
    if (charge.status !== 'PENDING') {
      throw new ConflictException(`Cobrança já está com status ${charge.status} — só é possível confirmar cobranças pendentes.`);
    }
    if (!charge.negotiationChargePlanId) {
      throw new ConflictException('Cobrança manual sem plano de negociação associado.');
    }

    const plan = await this.negotiationChargePlansRepository.findById(charge.negotiationChargePlanId);
    if (!plan) {
      throw new ConflictException('Plano de negociação associado a esta cobrança não foi encontrado.');
    }

    // findAll agora é paginado ({ data, total }); aqui só interessa se existe
    // ao menos um comprovante validado — o total resolve isso sem baixar linhas.
    const { total: validatedCount } = await this.receiptsRepository.findAll(plan.negotiationId, 'validado', 1, 1);
    if (validatedCount === 0) {
      throw new ConflictException(
        'É necessário validar ao menos um comprovante desta negociação antes de confirmar o recebimento manual.',
      );
    }

    return this.chargesRepository.confirmManual(chargeId, confirmedByUserId);
  }
}
