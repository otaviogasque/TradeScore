import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { CreateNegotiationDto } from '../presentation/create-negotiation.dto';
import { NEGOTIATION_STATUS_TO_PRISMA, toNegotiationResponse } from '../domain/negotiations.entity';

@Injectable()
export class CreateNegotiationsUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(dto: CreateNegotiationDto, createdById: string) {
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
