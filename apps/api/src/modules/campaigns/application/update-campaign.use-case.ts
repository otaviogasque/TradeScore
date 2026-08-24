import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CampaignsRepository } from '../infra/campaigns.repository';
import { toCampaignResponse } from '../domain/campaign.entity';
import { validateCampaignDates } from '../domain/campaign-rules';
import { UpdateCampaignDto } from '../presentation/update-campaign.dto';

@Injectable()
export class UpdateCampaignUseCase {
  constructor(private readonly campaignsRepository: CampaignsRepository) {}

  async execute(id: string, dto: UpdateCampaignDto) {
    const existing = await this.campaignsRepository.findById(id);
    if (!existing) throw new NotFoundException(`Campanha com ID ${id} não encontrada`);

    const startDate = dto.startDate ? new Date(dto.startDate) : existing.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    if (dto.startDate || dto.endDate) {
      const errors = validateCampaignDates(startDate, endDate);
      if (errors.length > 0) throw new BadRequestException(errors.join('; '));
    }

    const campaign = await this.campaignsRepository.update(id, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.startDate ? { startDate } : {}),
      ...(dto.endDate ? { endDate } : {}),
      ...(dto.maxDiscountPercent !== undefined ? { maxDiscountPercent: dto.maxDiscountPercent } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    });
    return toCampaignResponse(campaign);
  }
}
