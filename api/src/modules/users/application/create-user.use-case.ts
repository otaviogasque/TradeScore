import { Injectable, ConflictException } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';
import { CreateUserDto } from '../presentation/users.dto';

@Injectable()
export class CreateUserUseCase {
    constructor(private readonly usersRepository: UsersRepository) { }

    async execute(dto: CreateUserDto) {
        const existing = await this.usersRepository.findByEmail(dto.email);
        if (existing) {
            throw new ConflictException('Email já cadastrado');
        }
        return this.usersRepository.create(dto);
    }
}