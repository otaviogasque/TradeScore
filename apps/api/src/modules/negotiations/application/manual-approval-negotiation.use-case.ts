import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { ResourceNotFoundException, InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { canManuallyApprove } from '../domain/negotiation-rules';
import { NegotiationStatus } from '../domain/negotiation-status';
import { toNegotiationResponse } from '../domain/negotiations.entity';
import { NegotiationCompletionSideEffectsService } from './negotiation-completion-side-effects.service';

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
