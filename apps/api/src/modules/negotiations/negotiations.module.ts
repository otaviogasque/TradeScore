import { Module } from '@nestjs/common';
import { NegotiationsController } from './presentation/negotiations.controller';
import { CreateNegotiationsUseCase } from './application/create-negotiations.use-case';
import { ListNegotiationsUseCase } from './application/list-negotiations.use-case';
import { GetNegotiationUseCase } from './application/get-negotiation.use-case';
import { UpdateNegotiationUseCase } from './application/update-negotiation.use-case';
import { CloseNegotiationUseCase } from './application/close-negotiation.use-case';
import { DeleteNegotiationUseCase } from './application/delete-negotiation.use-case';
import { NegotiationsRepository } from './infra/negotiations.repository';
import { NotificationsModule } from '../notifications/notifications.module';
import { CommissionsModule } from '../commissions/commissions.module';

@Module({
  imports: [NotificationsModule, CommissionsModule],
  controllers: [NegotiationsController],
  providers: [
    CreateNegotiationsUseCase,
    ListNegotiationsUseCase,
    GetNegotiationUseCase,
    UpdateNegotiationUseCase,
    CloseNegotiationUseCase,
    DeleteNegotiationUseCase,
    NegotiationsRepository,
  ],
  exports: [NegotiationsRepository],
})
export class NegotiationsModule {}
