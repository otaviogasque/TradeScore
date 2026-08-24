import { Module } from '@nestjs/common';
import { CustomersController } from './presentation/customers.controller';
import { CreateCustomersUseCase } from './application/create-customers.use-case';
import { ListCustomersUseCase } from './application/list-customers.use-case';
import { GetCustomerUseCase } from './application/get-customer.use-case';
import { UpdateCustomerUseCase } from './application/update-customer.use-case';
import { DeleteCustomerUseCase } from './application/delete-customer.use-case';
import { CreateCustomerNoteUseCase } from './application/create-customer-note.use-case';
import { ListCustomerNotesUseCase } from './application/list-customer-notes.use-case';
import { DeleteCustomerNoteUseCase } from './application/delete-customer-note.use-case';
import { ImportCustomersUseCase } from './application/import-customers.use-case';
import { CustomersRepository } from './infra/customers.repository';
import { AddressesRepository } from './infra/addresses.repository';
import { ManageAddressesUseCase } from './application/manage-addresses.use-case';
import { CustomerImportRepository } from './infra/customer-import.repository';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { SetCustomerBlacklistUseCase } from './application/set-customer-blacklist.use-case';

@Module({
  imports: [NotificationsModule, SettingsModule],
  controllers: [CustomersController],
  providers: [
    CreateCustomersUseCase,
    ListCustomersUseCase,
    GetCustomerUseCase,
    UpdateCustomerUseCase,
    DeleteCustomerUseCase,
    ImportCustomersUseCase,
    CreateCustomerNoteUseCase,
    ListCustomerNotesUseCase,
    DeleteCustomerNoteUseCase,
    CustomersRepository,
    AddressesRepository,
    ManageAddressesUseCase,
    CustomerImportRepository,
    SetCustomerBlacklistUseCase,
  ],
  exports: [CustomersRepository],
})
export class CustomersModule {}
