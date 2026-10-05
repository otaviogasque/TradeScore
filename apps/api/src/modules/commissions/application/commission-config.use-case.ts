import { BadRequestException, Injectable } from '@nestjs/common';
import { CommissionsRepository } from '../infra/commissions.repository';
import { CommissionConfig, validateCommissionConfig } from '../domain/commission-policy';

@Injectable()
export class CommissionConfigUseCase {
  constructor(private readonly repo: CommissionsRepository) {}

  async get(): Promise<CommissionConfig & { partnerName: string | null }> {
    const config = await this.repo.getConfig();
    const partner = config.partnerUserId ? await this.repo.findActiveUser(config.partnerUserId) : null;
    return { ...config, partnerName: partner?.name ?? null };
  }

  async save(input: CommissionConfig): Promise<CommissionConfig & { partnerName: string | null }> {
    const config: CommissionConfig = {
      tiers: input.tiers.map((t) => ({ maxDays: t.maxDays ?? null, percent: Number(t.percent) })),
      partnerUserId: input.partnerUserId || null,
      negotiatorShare: Number(input.negotiatorShare),
    };
    const errors = validateCommissionConfig(config);
    if (config.partnerUserId && !(await this.repo.findActiveUser(config.partnerUserId))) {
      errors.push('Usuário da dupla não encontrado');
    }
    if (errors.length > 0) throw new BadRequestException(errors);
    await this.repo.saveConfig(config);
    return this.get();
  }
}
