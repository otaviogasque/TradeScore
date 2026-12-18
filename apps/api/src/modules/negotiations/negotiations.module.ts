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
import { ManualApprovalNegotiationUseCase } from './application/manual-approval-negotiation.use-case';
import { ReviewNegotiationDiscountApprovalUseCase } from './application/review-negotiation-discount-approval.use-case';
import { NegotiationCompletionSideEffectsService } from './application/negotiation-completion-side-effects.service';
import { PipedriveRenegotiationService } from '../../infra/pipedrive/pipedrive-renegotiation.service';
import { NegotiationApprovalService } from './application/negotiation-approval.service';
import { UpdateRenegotiationTermUseCase } from './application/update-renegotiation-term.use-case';
import { HandleClicksignWebhookUseCase } from './application/handle-clicksign-webhook.use-case';
import { ClicksignWebhookController } from './presentation/clicksign-webhook.controller';
import { GetRenegotiationTermFileUseCase } from './application/get-renegotiation-term-file.use-case';
import { NotificationsModule } from '../notifications/notifications.module';
import { CommissionsModule } from '../commissions/commissions.module';
import { CustomersModule } from '../customers/customers.module';
import { FinancialTitlesModule } from '../financial-titles/financial-titles.module';
import { UsersModule } from '../users/users.module';
import { SettingsModule } from '../settings/settings.module';
import { ReceiptsModule } from '../receipts/receipts.module';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { BigQueryWritebackModule } from '../bigquery-writeback/bigquery-writeback.module';

@Module({
  imports: [NotificationsModule, CommissionsModule, CustomersModule, FinancialTitlesModule, UsersModule, SettingsModule, ReceiptsModule, CampaignsModule, BigQueryWritebackModule],
  controllers: [NegotiationsController, ClicksignWebhookController],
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
    ManualApprovalNegotiationUseCase,
    ReviewNegotiationDiscountApprovalUseCase,
    NegotiationCompletionSideEffectsService,
    PipedriveRenegotiationService,
    NegotiationApprovalService,
    NegotiationsRepository,
    UpdateRenegotiationTermUseCase,
    HandleClicksignWebhookUseCase,
    GetRenegotiationTermFileUseCase,
  ],
  exports: [NegotiationsRepository, NegotiationCompletionSideEffectsService, NegotiationApprovalService],
})
export class NegotiationsModule {}
