import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersController } from './presentation/users.controller';
import { CreateUsersUseCase } from './application/create-users.use-case';
import { ListUsersUseCase } from './application/list-users.use-case';
import { GetUserUseCase } from './application/get-user.use-case';
import { UpdateUserUseCase } from './application/update-user.use-case';
import { DeleteUserUseCase } from './application/delete-user.use-case';
import { SyncSpotUsersUseCase } from './application/sync-spot-users.use-case';
import { UpdateUserPermissionsUseCase } from './application/update-user-permissions.use-case';
import { UsersRepository } from './infra/users.repository';

@Module({
  imports: [AuthModule],
  controllers: [UsersController],
  providers: [
    CreateUsersUseCase,
    ListUsersUseCase,
    GetUserUseCase,
    UpdateUserUseCase,
    DeleteUserUseCase,
    SyncSpotUsersUseCase,
    UpdateUserPermissionsUseCase,
    UsersRepository,
  ],
  exports: [UsersRepository],
})
export class UsersModule {}
