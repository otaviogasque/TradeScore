import { Injectable, NotFoundException } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';
import { toUserResponse } from '../domain/users.entity';
import { UpdateUserPermissionsDto } from '../presentation/update-user-permissions.dto';

@Injectable()
export class UpdateUserPermissionsUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(id: string, dto: UpdateUserPermissionsDto) {
    const existing = await this.usersRepository.findById(id);
    if (!existing) throw new NotFoundException('Usuário não encontrado');

    // Merge, não substituição — uma chamada que só manda algumas chaves não
    // apaga as outras exceções já salvas.
    const current = (existing.customPermissions as Record<string, boolean> | null) ?? {};
    const customPermissions = { ...current, ...dto };

    const updated = await this.usersRepository.update(id, { customPermissions });
    return toUserResponse(updated);
  }
}
