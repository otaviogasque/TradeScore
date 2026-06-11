import { Injectable } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';
import { UpdateUserDto } from '../presentation/users.dto';

@Injectable()
export class UpdateUserUseCase {
    constructor(private readonly usersRepository: UsersRepository) { }

    async execute(id: string, dto: UpdateUserDto) {
        return this.usersRepository.update(id, dto);
    }
}