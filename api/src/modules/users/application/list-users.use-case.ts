import { Injectable } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';

@Injectable()
export class ListUsersUseCase {
    constructor(private readonly usersRepository: UsersRepository) { }

    async execute() {
        return this.usersRepository.findAll();
    }
}