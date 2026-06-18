import { ConflictException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersRepository } from '../infra/users.repository';
import { ROLE_TO_PRISMA, toUserResponse } from '../domain/users.entity';
import { CreateUserDto } from '../presentation/create-user.dto';

@Injectable()
export class CreateUsersUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(dto: CreateUserDto) {
    const existing = await this.usersRepository.findByEmail(dto.email);
    if (existing) throw new ConflictException('E-mail já cadastrado');

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.usersRepository.create({
      name: dto.name,
      email: dto.email,
      passwordHash,
      role: ROLE_TO_PRISMA[dto.role] as any,
      department: dto.department,
      phone: dto.phone,
      ddi: dto.ddi,
    });

    return toUserResponse(user);
  }
}

