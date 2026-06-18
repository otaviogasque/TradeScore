import { Injectable } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';
import { toUserResponse } from '../domain/users.entity';
import { ResourceNotFoundException } from '../../../shared/exceptions/app.exceptions';

@Injectable()
export class GetUserUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(id: string) {
    const user = await this.usersRepository.findById(id);
    if (!user) throw new ResourceNotFoundException('Usuário', id);
    return toUserResponse(user);
  }
}
