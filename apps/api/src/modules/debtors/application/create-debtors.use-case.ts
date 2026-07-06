import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';
import { CreateDebtorDto } from '../presentation/create-debtor.dto';
import { DEBTOR_STATUS_TO_PRISMA, toDebtorResponse } from '../domain/debtors.entity';
import { ResourceConflictException } from '../../../shared/exceptions/app.exceptions';
import { NotificationsService } from '../../notifications/application/notifications.service';

@Injectable()
export class CreateDebtorsUseCase {
  constructor(
    private readonly debtorsRepository: DebtorsRepository,
    private readonly notificationsService: NotificationsService,
  ) {}

  async execute(dto: CreateDebtorDto, createdById: string) {
    let debtor: any;
    try {
      debtor = await this.debtorsRepository.create({
      name: dto.name,
      cpfCnpj: dto.cpfCnpj,
      email: dto.email,
      phone: dto.phone,
      ddi: dto.ddi,
      address: dto.address,
      city: dto.city,
      state: dto.state,
      zipCode: dto.zipCode,
      country: dto.country,
      profession: dto.profession,
      product: dto.product,
      tag: dto.tag,
      seller: dto.seller,
      notes: dto.notes,
      status: dto.status ? (DEBTOR_STATUS_TO_PRISMA[dto.status] as any) : undefined,
      totalDebt: dto.totalDebt,
      debtDate: dto.debtDate ? new Date(dto.debtDate) : undefined,
      originalPurchaseAmount: dto.originalPurchaseAmount,
      purchaseDate: dto.purchaseDate ? new Date(dto.purchaseDate) : undefined,
      paymentMethod: dto.paymentMethod,
      originalInstallments: dto.originalInstallments,
      installmentAmount: dto.installmentAmount,
      defaultStartDate: dto.defaultStartDate ? new Date(dto.defaultStartDate) : undefined,
      paidInstallments: dto.paidInstallments,
      accruedInterest: dto.accruedInterest,
      penalties: dto.penalties,
      createdById,
    });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ResourceConflictException('Já existe um inadimplente com este CPF/CNPJ');
      }
      throw new InternalServerErrorException('Erro ao processar a solicitação');
    }
    const response = toDebtorResponse(debtor);
    this.notificationsService.notifyManagers(
      'INFO',
      'Novo inadimplente cadastrado',
      `${response.name} foi adicionado à carteira de inadimplentes.`,
    ).catch(() => {});
    return response;
  }
}
