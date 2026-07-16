import { Module } from '@nestjs/common';
import { NegotiationsController } from './presentation/negotiations.controller';
import { CreateNegotiationsUseCase } from './application/create-negotiations.use-case';
import { ListNegotiationsUseCase } from './application/list-negotiations.use-case';
import { GetNegotiationUseCase } from './application/get-negotiation.use-case';
import { UpdateNegotiationUseCase } from './application/update-negotiation.use-case';
import { CloseNegotiationUseCase } from './application/close-negotiation.use-case';
import { ArchiveNegotiationUseCase } from './application/archive-negotiation.use-case';
import { DeleteNegotiationUseCase } from './application/delete-negotiation.use-case';
import { ListDiscardedNegotiationsUseCase } from './application/list-discarded-negotiations.use-case';
import { RestoreNegotiationUseCase } from './application/restore-negotiation.use-case';
import { ListNegotiationNotesUseCase } from './application/list-negotiation-notes.use-case';
import { CreateNegotiationNoteUseCase } from './application/create-negotiation-note.use-case';
import { DeleteNegotiationNoteUseCase } from './application/delete-negotiation-note.use-case';
import { NegotiationsRepository } from './infra/negotiations.repository';
import { NotificationsModule } from '../notifications/notifications.module';
import { CommissionsModule } from '../commissions/commissions.module';
import { CustomersModule } from '../customers/customers.module';

@Module({
  imports: [NotificationsModule, CommissionsModule, CustomersModule],
  controllers: [NegotiationsController],
  providers: [
    CreateNegotiationsUseCase,
    ListNegotiationsUseCase,
    GetNegotiationUseCase,
    UpdateNegotiationUseCase,
    CloseNegotiationUseCase,
    ArchiveNegotiationUseCase,
    DeleteNegotiationUseCase,
    ListDiscardedNegotiationsUseCase,
    RestoreNegotiationUseCase,
    ListNegotiationNotesUseCase,
    CreateNegotiationNoteUseCase,
    DeleteNegotiationNoteUseCase,
    NegotiationsRepository,
  ],
  exports: [NegotiationsRepository],
})
export class NegotiationsModule {}
