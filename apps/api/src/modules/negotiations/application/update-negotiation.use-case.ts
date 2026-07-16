import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { UpdateNegotiationDto } from '../presentation/update-negotiation.dto';
import { NEGOTIATION_STATUS_TO_PRISMA, toNegotiationResponse } from '../domain/negotiations.entity';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { CommissionsRepository } from '../../commissions/infra/commissions.repository';
import { DEFAULT_COMMISSION_PERCENTAGE } from '../../commissions/domain/commission.entity';

@Injectable()
export class UpdateNegotiationUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly notificationsService: NotificationsService,
    private readonly commissionsRepository: CommissionsRepository,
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
        `Negociação com ${(existing as any).customer?.name ?? 'cliente'} chegou a um acordo.`,
      ).catch(() => {});

      const userId = (existing as any).createdById;
      // Payment method agora vive em FinancialTitle, não em Customer — sem
      // vínculo direto ainda entre Negotiation e o(s) título(s) cobertos
      // (NegotiationInstallment), cai no rate padrão até essa cobertura ser
      // implementada.
      const paymentMethod = '';
      if (userId) {
        const rule = paymentMethod
          ? await this.commissionsRepository.findRuleByPaymentMethod(paymentMethod)
          : null;
        const rate = rule ? Number(rule.percentage) : DEFAULT_COMMISSION_PERCENTAGE;
        const recovered = Number((negotiation as any).amountRecovered ?? (negotiation as any).proposedAmount ?? 0);
        this.commissionsRepository.createCommission({
          negotiationId: id,
          userId,
          paymentMethod,
          amount: (recovered * rate) / 100,
          rate,
        }).catch(() => {});
      }
    }

    return response;
  }
}
