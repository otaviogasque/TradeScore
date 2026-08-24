import { BadRequestException, Injectable } from '@nestjs/common';
import { CampaignsRepository } from '../infra/campaigns.repository';
import { toCampaignResponse } from '../domain/campaign.entity';
import { validateCampaignDates } from '../domain/campaign-rules';
import { CreateCampaignDto } from '../presentation/create-campaign.dto';

@Injectable()
export class CreateCampaignUseCase {
  constructor(private readonly campaignsRepository: CampaignsRepository) {}

  async execute(dto: CreateCampaignDto) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    const errors = validateCampaignDates(startDate, endDate);
    if (errors.length > 0) throw new BadRequestException(errors.join('; '));

    const campaign = await this.campaignsRepository.create({
      name: dto.name,
      description: dto.description,
      startDate,
      endDate,
      maxDiscountPercent: dto.maxDiscountPercent,
      isActive: dto.isActive ?? true,
    });
    return toCampaignResponse(campaign);
  }
}
