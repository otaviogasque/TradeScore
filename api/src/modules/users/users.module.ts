import { Module } from '@nestjs/common';
import { UsersController } from './presentation/users.controller';
import { CreateUserUseCase } from './application/create-user.use-case';
import { ListUsersUseCase } from './application/list-users.use-case';
import { UpdateUserUseCase } from './application/update-user.use-case';
import { UsersRepository } from './infra/users.repository';

@Module({
    controllers: [UsersController],
    providers: [
        CreateUserUseCase,
        ListUsersUseCase,
        UpdateUserUseCase,
        UsersRepository,
    ],
    exports: [UsersRepository],
})
export class UsersModule { }