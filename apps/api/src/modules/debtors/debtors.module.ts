import { Module } from '@nestjs/common';
import { DebtorsController } from './presentation/debtors.controller';
import { CreateDebtorsUseCase } from './application/create-debtors.use-case';
import { ListDebtorsUseCase } from './application/list-debtors.use-case';
import { GetDebtorUseCase } from './application/get-debtor.use-case';
import { UpdateDebtorUseCase } from './application/update-debtor.use-case';
import { DeleteDebtorUseCase } from './application/delete-debtor.use-case';
import { CreateDebtorNoteUseCase } from './application/create-debtor-note.use-case';
import { ListDebtorNotesUseCase } from './application/list-debtor-notes.use-case';
import { DeleteDebtorNoteUseCase } from './application/delete-debtor-note.use-case';
import { ImportDebtorsUseCase } from './application/import-debtors.use-case';
import { DebtorsRepository } from './infra/debtors.repository';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [NotificationsModule],
  controllers: [DebtorsController],
  providers: [
    CreateDebtorsUseCase,
    ListDebtorsUseCase,
    GetDebtorUseCase,
    UpdateDebtorUseCase,
    DeleteDebtorUseCase,
    ImportDebtorsUseCase,
    CreateDebtorNoteUseCase,
    ListDebtorNotesUseCase,
    DeleteDebtorNoteUseCase,
    DebtorsRepository,
  ],
  exports: [DebtorsRepository],
})
export class DebtorsModule {}
