import { Injectable } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';
import { toUserResponse } from '../domain/users.entity';

@Injectable()
export class ListUsersUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(page = 1, limit = 25) {
    const { data, total } = await this.usersRepository.findAll(page, limit);
    return {
      data: data.map(toUserResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
