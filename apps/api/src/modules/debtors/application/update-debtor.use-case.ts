import { Injectable, NotFoundException } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';
import { UpdateDebtorDto } from '../presentation/update-debtor.dto';
import { DEBTOR_STATUS_TO_PRISMA, toDebtorResponse } from '../domain/debtors.entity';
import { NotificationsService } from '../../notifications/application/notifications.service';

@Injectable()
export class UpdateDebtorUseCase {
  constructor(
    private readonly debtorsRepository: DebtorsRepository,
    private readonly notificationsService: NotificationsService,
  ) {}

  async execute(id: string, dto: UpdateDebtorDto) {
    const existing = await this.debtorsRepository.findById(id);
    if (!existing) throw new NotFoundException('Devedor não encontrado');

    const data: any = { ...dto };
    if (dto.status) data.status = DEBTOR_STATUS_TO_PRISMA[dto.status] ?? dto.status;
    if (dto.debtDate) data.debtDate = new Date(dto.debtDate);
    if (dto.purchaseDate) data.purchaseDate = new Date(dto.purchaseDate);
    if (dto.defaultStartDate) data.defaultStartDate = new Date(dto.defaultStartDate);

    const debtor = await this.debtorsRepository.update(id, data);
    const response = toDebtorResponse(debtor);

    if (response.status === 'quitado') {
      this.notificationsService.notifyManagers(
        'SUCCESS',
        'Dívida quitada',
        `${response.name} quitou a dívida.`,
      ).catch(() => {});
    }

    return response;
  }
}
