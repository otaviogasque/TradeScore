import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse } from '../domain/negotiations.entity';
import { ResourceNotFoundException, InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { canCloseNegotiation } from '../domain/negotiation-rules';
import { NegotiationStatus } from '../domain/negotiation-status';
import { NotificationsService } from '../../notifications/application/notifications.service';

@Injectable()
export class CloseNegotiationUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly notificationsService: NotificationsService,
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
