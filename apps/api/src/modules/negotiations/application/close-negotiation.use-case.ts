import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse } from '../domain/negotiations.entity';
import { ResourceNotFoundException, InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { canCloseNegotiation } from '../domain/negotiation-rules';
import { NegotiationStatus } from '../domain/negotiation-status';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';

@Injectable()
export class CloseNegotiationUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly notificationsService: NotificationsService,
    private readonly enqueueBigQueryStatus: EnqueueNegotiationStatusUseCase,
  ) {}

  async execute(id: string, reason?: string) {
    const negotiation = await this.negotiationsRepository.findById(id);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', id);

    const currentStatus = negotiation.status as NegotiationStatus;
    if (!canCloseNegotiation(currentStatus)) {
      throw new InvalidOperationException(
        `Negociação com status '${negotiation.status}' não pode ser encerrada`,
      );
    }

    const updated = await this.negotiationsRepository.closeAndRevertInstallments(id, {
      status: NegotiationStatus.CANCELLED,
      notes: reason
        ? `${negotiation.notes ? negotiation.notes + '\n' : ''}Encerrada: ${reason}`
        : negotiation.notes,
    });

    const response = toNegotiationResponse(updated);

    // Sem isto, uma negociação acordada e depois cancelada ficava AGREED no
    // BigQuery para sempre: só acordo e conclusão eram devolvidos. O caso de uso
    // nunca lança — devolver é subproduto e não pode desfazer o cancelamento.
    await this.enqueueBigQueryStatus.execute(id);

    this.notificationsService.notifyManagers(
      'WARNING',
      'Negociação encerrada',
      `Negociação com ${(negotiation as any).customer?.name ?? 'cliente'} foi encerrada${reason ? ': ' + reason : ''}.`,
      ['ADMIN', 'MANAGER'],
      '/negotiations',
    ).catch(() => {});
    return response;
  }
}
