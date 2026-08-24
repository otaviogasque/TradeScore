import { Injectable, NotFoundException } from '@nestjs/common';
import { CampaignsRepository } from '../infra/campaigns.repository';

@Injectable()
export class DeleteCampaignUseCase {
  constructor(private readonly campaignsRepository: CampaignsRepository) {}

  async execute(id: string) {
    const existing = await this.campaignsRepository.findById(id);
    if (!existing) throw new NotFoundException(`Campanha com ID ${id} não encontrada`);
    await this.campaignsRepository.softDelete(id);
  }
}
