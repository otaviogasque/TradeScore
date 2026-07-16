import { Injectable } from '@nestjs/common';
import { CommissionsRepository } from '../infra/commissions.repository';

@Injectable()
export class UpsertCommissionRuleUseCase {
  constructor(private readonly repo: CommissionsRepository) {}

  execute(paymentMethod: string, percentage: number) {
    return this.repo.upsertRule(paymentMethod, percentage);
  }
}
