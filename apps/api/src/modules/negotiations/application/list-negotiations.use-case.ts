import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { toNegotiationResponse } from '../domain/negotiations.entity';

@Injectable()
export class ListNegotiationsUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(
    customerId?: string,
    status?: string,
    createdById?: string,
    includeArchived?: boolean,
    pendingDiscountApproval?: boolean,
  ) {
    const negotiations = await this.negotiationsRepository.findAll(
      customerId,
      status,
      createdById,
      includeArchived,
      pendingDiscountApproval,
    );
    return negotiations.map(toNegotiationResponse);
  }

  async getActiveLock(customerId: string) {
    if (!customerId) return { lockedById: null, lockedByName: null };
    const active = await this.negotiationsRepository.findActiveByCustomer(customerId);
    if (!active) return { lockedById: null, lockedByName: null };
    return {
      lockedById: active.createdById,
      lockedByName: (active as any).createdBy?.name ?? null,
    };
  }
}
