import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { ResourceNotFoundException, InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { canManuallyApprove } from '../domain/negotiation-rules';
import { NegotiationStatus } from '../domain/negotiation-status';
import { toNegotiationResponse } from '../domain/negotiations.entity';
import { NegotiationCompletionSideEffectsService } from './negotiation-completion-side-effects.service';
import { ReceiptsRepository } from '../../receipts/infra/receipts.repository';

// Substitui o antigo comportamento do front (PUT cru setando amountRecovered =
// proposedAmount / remainingBalance = 0): agora a baixa de fato acontece no
// backend, reaproveitando a mesma lógica usada pela confirmação automática de
// pagamento (registerRecoveryAndComplete), só que forçando o valor a cobrir todo
// o restante em vez de esperar um pagamento de gateway.
@Injectable()
export class ManualApprovalNegotiationUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly completionSideEffects: NegotiationCompletionSideEffectsService,
    private readonly receiptsRepository: ReceiptsRepository,
  ) {}

  async execute(id: string) {
    const negotiation = await this.negotiationsRepository.findById(id);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', id);

    const currentStatus = negotiation.status as NegotiationStatus;
    if (!canManuallyApprove(currentStatus)) {
      throw new InvalidOperationException(
        `Negociação com status '${negotiation.status}' não pode ser aprovada manualmente`,
      );
    }

    // Comprovante é obrigatório para aprovação manual — sem ele não há como
    // comprovar o recebimento que justifica dar baixa na negociação. Validado
    // aqui (não só na UI) para a regra não poder ser burlada via API direta.
    const receiptCount = await this.receiptsRepository.countByNegotiation(id);
    if (receiptCount === 0) {
      throw new InvalidOperationException(
        'É necessário anexar um comprovante antes de aprovar manualmente a negociação',
      );
    }

    const remaining =
      (negotiation as any).remainingBalance != null
        ? Number((negotiation as any).remainingBalance)
        : Number((negotiation as any).proposedAmount) - Number((negotiation as any).amountRecovered ?? 0);

    const { negotiation: updated, justCompleted } = await this.negotiationsRepository.registerRecoveryAndComplete(
      id,
      Math.max(0, remaining),
    );

    if (justCompleted) {
      this.completionSideEffects.handle(updated, 'concluido').catch(() => {});
    }

    return toNegotiationResponse(updated);
  }
}
