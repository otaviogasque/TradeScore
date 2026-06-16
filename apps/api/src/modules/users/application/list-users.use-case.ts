import { Injectable } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';
import { toUserResponse } from '../domain/users.entity';

@Injectable()
export class ListUsersUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute() {
    const users = await this.usersRepository.findAll();
    return users.map(toUserResponse);
  }
}
