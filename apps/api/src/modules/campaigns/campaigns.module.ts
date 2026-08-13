import { Module } from '@nestjs/common';
import { CampaignsController } from './presentation/campaigns.controller';
import { ListCampaignsUseCase } from './application/list-campaigns.use-case';
import { CreateCampaignUseCase } from './application/create-campaign.use-case';
import { UpdateCampaignUseCase } from './application/update-campaign.use-case';
import { DeleteCampaignUseCase } from './application/delete-campaign.use-case';
import { CampaignsRepository } from './infra/campaigns.repository';

@Module({
  controllers: [CampaignsController],
  providers: [
    ListCampaignsUseCase,
    CreateCampaignUseCase,
    UpdateCampaignUseCase,
    DeleteCampaignUseCase,
    CampaignsRepository,
  ],
  exports: [CampaignsRepository],
})
export class CampaignsModule {}
