import { Injectable } from '@nestjs/common';
import { CampaignsRepository } from '../infra/campaigns.repository';
import { toCampaignResponse } from '../domain/campaign.entity';

@Injectable()
export class ListCampaignsUseCase {
  constructor(private readonly campaignsRepository: CampaignsRepository) {}

  async execute(onlyActive?: boolean) {
    const campaigns = await this.campaignsRepository.findAll(onlyActive);
    return campaigns.map(toCampaignResponse);
  }
}
