import { Injectable } from '@nestjs/common';
import { CommissionsRepository } from '../infra/commissions.repository';

@Injectable()
export class UpdateCommissionRateUseCase {
  constructor(private readonly repo: CommissionsRepository) {}

  execute(userId: string, rate: number) {
    return this.repo.upsertRate(userId, rate);
  }
}
