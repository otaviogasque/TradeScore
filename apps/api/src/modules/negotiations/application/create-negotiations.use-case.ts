import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { DebtorsRepository } from '../../debtors/infra/debtors.repository';
import { CreateNegotiationDto } from '../presentation/create-negotiation.dto';
import { NEGOTIATION_STATUS_TO_PRISMA, toNegotiationResponse } from '../domain/negotiations.entity';

@Injectable()
export class CreateNegotiationsUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly debtorsRepository: DebtorsRepository,
  ) {}

  async execute(dto: CreateNegotiationDto, createdById: string, userRole: string) {
    const debtor = await this.debtorsRepository.findById(dto.debtorId);
    if (!debtor) {
      throw new NotFoundException(`Inadimplente com ID ${dto.debtorId} não encontrado`);
    }

    if (userRole === 'OPERATOR') {
      const active = await this.negotiationsRepository.findActiveByDebtor(dto.debtorId) as any;
      if (active && active.createdById !== createdById) {
        throw new ConflictException(
          `Este inadimplente já está em negociação com ${active.createdBy?.name ?? 'outro operador'}`,
        );
      }
    }

    const negotiation = await this.negotiationsRepository.create({
      debtorId: dto.debtorId,
      createdById,
      status: dto.status ? (NEGOTIATION_STATUS_TO_PRISMA[dto.status] as any) : undefined,
      originalAmount: dto.originalAmount,
      proposedAmount: dto.proposedAmount,
      discountAmount: dto.discountAmount,
      discountPercent: dto.discountPercent,
      installments: dto.installments ?? 1,
      notes: dto.notes,
    });
    return toNegotiationResponse(negotiation);
  }
}
