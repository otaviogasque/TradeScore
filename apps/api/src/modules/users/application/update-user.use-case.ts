import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersRepository } from '../infra/users.repository';
import { ROLE_TO_PRISMA, toUserResponse } from '../domain/users.entity';
import { UpdateUserDto } from '../presentation/update-user.dto';
import { SpotUserLookupService } from '../../auth/infra/spot-user-lookup.service';

export interface UpdateUserRequester {
  id: string;
  role: string;
}

@Injectable()
export class UpdateUserUseCase {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly spotUserLookupService: SpotUserLookupService,
  ) {}

  // Só quem já é DEV pode atribuir o papel 'dev' a alguém — senão qualquer
  // papel com manage_users poderia se auto-promover a DEV via este endpoint.
  //
  // Exceção: um DEV que trocou o PRÓPRIO papel pra testar outros perfis (ex.:
  // "gestor") perde essa permissão e ficaria trancado fora do próprio papel.
  // Nesse caso — e só quando o alvo é a própria conta — reconsulta o TradeSpot
  // ao vivo (mesma fonte de verdade usada no login) e confirma que o setor
  // dessa pessoa realmente resolve pra DEV antes de permitir a auto-restauração.
  // Isso não abre brecha: ninguém sem o setor TEI no TradeSpot passa por aqui.
  async execute(id: string, dto: UpdateUserDto, requester?: UpdateUserRequester) {
    const existing = await this.usersRepository.findById(id);
    if (!existing) throw new NotFoundException('Usuário não encontrado');

    if (dto.role === 'dev' && requester?.role !== 'DEV') {
      const isSelf = requester?.id === id;
      const spotUser = isSelf ? await this.spotUserLookupService.lookup(existing.email) : null;
      // eslint-disable-next-line no-console
      console.log('[DEBUG self-restore]', JSON.stringify({ targetId: id, targetEmail: existing.email, requester, isSelf, spotUser }));
      if (!isSelf || spotUser?.role !== 'DEV') {
        throw new ForbiddenException('Só um usuário DEV pode atribuir o papel Dev');
      }
    }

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
