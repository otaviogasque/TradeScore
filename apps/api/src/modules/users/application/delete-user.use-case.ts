import { Injectable, NotFoundException } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';

@Injectable()
export class DeleteUserUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.usersRepository.findById(id);
    if (!existing) throw new NotFoundException('Usuário não encontrado');
    await this.usersRepository.softDelete(id);
  }
}
