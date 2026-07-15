import { Injectable } from '@nestjs/common';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';

@Injectable()
export class ListNegotiationChargePlansUseCase {
  constructor(private readonly repo: NegotiationChargePlansRepository) {}

  async execute(negotiationId: string) {
    const plans = await this.repo.findAllByNegotiationId(negotiationId);
    return plans.map((plan) => ({ ...plan, totalValue: Number(plan.totalValue) }));
  }
}
