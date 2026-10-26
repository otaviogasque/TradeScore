import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { NotificationsRepository } from '../../notifications/infra/notifications.repository';
import { ResourceNotFoundException, InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { toNegotiationResponse } from '../domain/negotiations.entity';
import { requiresInstallmentsApproval } from '../domain/negotiation-rules';
import { ReviewDiscountApprovalDto } from '../presentation/review-discount-approval.dto';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';

const DECISION_TO_STATUS: Record<ReviewDiscountApprovalDto['decision'], 'APPROVED' | 'REJECTED'> = {
  approved: 'APPROVED',
  rejected: 'REJECTED',
};

const DECISION_COPY: Record<ReviewDiscountApprovalDto['decision'], { title: string; verb: string }> = {
  approved: { title: 'Desconto aprovado', verb: 'foi aprovado' },
  rejected: { title: 'Desconto rejeitado', verb: 'foi rejeitado' },
};

const INSTALLMENTS_DECISION_COPY: Record<ReviewDiscountApprovalDto['decision'], { title: string; verb: string }> = {
  approved: { title: 'Negociação aprovada', verb: 'foi aprovada' },
  rejected: { title: 'Negociação rejeitada', verb: 'foi rejeitada' },
};

@Injectable()
export class ReviewNegotiationDiscountApprovalUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly notificationsRepository: NotificationsRepository,
    private readonly enqueueBigQueryStatus: EnqueueNegotiationStatusUseCase,
  ) {}

  async execute(id: string, dto: ReviewDiscountApprovalDto, reviewerId: string) {
    const negotiation = await this.negotiationsRepository.findById(id);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', id);

    if ((negotiation as any).discountApprovalStatus !== 'PENDING') {
      throw new InvalidOperationException(
        'Esta negociação não tem uma solicitação de aprovação de desconto pendente',
      );
    }

    const updated = await this.negotiationsRepository.update(id, {
      discountApprovalStatus: DECISION_TO_STATUS[dto.decision],
      discountApprovedById: reviewerId,
      discountApprovedAt: new Date(),
    });

    // `discount_approval_status` é uma das colunas devolvidas, mas nada a
    // atualizava: ficava PENDING no BigQuery mesmo depois da decisão.
    await this.enqueueBigQueryStatus.execute(id);

    // Aprovação pedida por parcelamento longo (24x+) não fala em "desconto".
    const plannedInstallments = (negotiation as any).plannedInstallments ?? 0;
    const longInstallments = requiresInstallmentsApproval(plannedInstallments);
    const copy = longInstallments ? INSTALLMENTS_DECISION_COPY[dto.decision] : DECISION_COPY[dto.decision];
    const customerName = (negotiation as any).customer?.name ?? 'cliente';
    const createdById = (negotiation as any).createdById;
    if (createdById) {
      this.notificationsRepository
        .create({
          userId: createdById,
          type: dto.decision === 'approved' ? 'SUCCESS' : 'WARNING',
          title: copy.title,
          message: longInstallments
            ? `A negociação com ${customerName} (parcelamento em ${plannedInstallments}x) ${copy.verb}.`
            : `O desconto da negociação com ${customerName} ${copy.verb}.`,
          link: '/negotiations',
        })
        .catch(() => {});
    }

    return toNegotiationResponse(updated);
  }
}
