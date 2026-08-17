import { Module } from '@nestjs/common';
import { GuideController } from './presentation/guide.controller';
import { ManageGuideContentUseCase } from './application/manage-guide-content.use-case';
import { GuideRepository } from './infra/guide.repository';

@Module({
  controllers: [GuideController],
  providers: [ManageGuideContentUseCase, GuideRepository],
})
export class GuideModule {}
