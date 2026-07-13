import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { CreateNegotiationDto } from '../presentation/create-negotiation.dto';
import { NEGOTIATION_STATUS_TO_PRISMA, toNegotiationResponse } from '../domain/negotiations.entity';

@Injectable()
export class CreateNegotiationsUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly customersRepository: CustomersRepository,
  ) {}

  async execute(dto: CreateNegotiationDto, createdById: string, userRole: string) {
    const customer = await this.customersRepository.findById(dto.customerId);
    if (!customer) {
      throw new NotFoundException(`Cliente com ID ${dto.customerId} não encontrado`);
    }

    if (userRole === 'OPERATOR') {
      const active = await this.negotiationsRepository.findActiveByCustomer(dto.customerId) as any;
      if (active && active.createdById !== createdById) {
        throw new ConflictException(
          `Este cliente já está em negociação com ${active.createdBy?.name ?? 'outro operador'}`,
        );
      }
    }

    const negotiation = await this.negotiationsRepository.create({
      customerId: dto.customerId,
      createdById,
      status: dto.status ? (NEGOTIATION_STATUS_TO_PRISMA[dto.status] as any) : undefined,
      originalAmount: dto.originalAmount,
      proposedAmount: dto.proposedAmount,
      discountAmount: dto.discountAmount,
      discountPercent: dto.discountPercent,
      plannedInstallments: dto.plannedInstallments ?? 1,
      notes: dto.notes,
    });
    return toNegotiationResponse(negotiation);
  }
}
