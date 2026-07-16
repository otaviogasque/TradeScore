import { Injectable } from '@nestjs/common';
import { CommissionsRepository } from '../infra/commissions.repository';

@Injectable()
export class ListCommissionRulesUseCase {
  constructor(private readonly repo: CommissionsRepository) {}

  execute() {
    return this.repo.findAllRules();
  }
}
