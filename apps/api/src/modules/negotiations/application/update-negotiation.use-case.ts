import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { UpdateNegotiationDto } from '../presentation/update-negotiation.dto';
import { NEGOTIATION_STATUS_TO_PRISMA, toNegotiationResponse } from '../domain/negotiations.entity';
import { NotificationsService } from '../../notifications/application/notifications.service';

@Injectable()
export class UpdateNegotiationUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly notificationsService: NotificationsService,
  ) {}

  async execute(id: string, dto: UpdateNegotiationDto) {
    const existing = await this.negotiationsRepository.findById(id);
    if (!existing) throw new NotFoundException('Negociação não encontrada');

    const data: any = { ...dto };
    if (dto.status) data.status = NEGOTIATION_STATUS_TO_PRISMA[dto.status] ?? dto.status;

    const negotiation = await this.negotiationsRepository.update(id, data);
    const response = toNegotiationResponse(negotiation);

    if (response.status === 'acordado') {
      this.notificationsService.notifyManagers(
        'SUCCESS',
        'Acordo fechado',
        `Negociação com ${(existing as any).debtor?.name ?? 'devedor'} chegou a um acordo.`,
      ).catch(() => {});
    }

    return response;
  }
}
