import { Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersRepository } from '../infra/users.repository';
import { ROLE_TO_PRISMA, toUserResponse } from '../domain/users.entity';
import { UpdateUserDto } from '../presentation/update-user.dto';

@Injectable()
export class UpdateUserUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(id: string, dto: UpdateUserDto) {
    const existing = await this.usersRepository.findById(id);
    if (!existing) throw new NotFoundException('Usuário não encontrado');

    const data: any = {};
    if (dto.name) data.name = dto.name;
    if (dto.email) data.email = dto.email;
    if (dto.role) data.role = ROLE_TO_PRISMA[dto.role];
    if (dto.department !== undefined) data.department = dto.department;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.ddi !== undefined) data.ddi = dto.ddi;
    if (dto.password) data.passwordHash = await bcrypt.hash(dto.password, 10);
    if (dto.isActive !== undefined) data.status = dto.isActive ? 'ACTIVE' : 'INACTIVE';

    const updated = await this.usersRepository.update(id, data);
    return toUserResponse(updated);
  }
}
