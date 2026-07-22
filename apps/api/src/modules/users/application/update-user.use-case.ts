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

const USER_MANAGER_ROLES = ['DEV', 'ADMIN'];

@Injectable()
export class UpdateUserUseCase {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly spotUserLookupService: SpotUserLookupService,
  ) {}

  // Editar qualquer usuário (papel, permissões ou dados) é exclusivo de
  // DEV/ADMIN — Gestor e Operador só visualizam a lista (ver
  // PermissionsGuard/RolesGuard nas rotas de create/delete/permissions).
  //
  // Exceção: alguém do setor TEI no TradeSpot pode sempre trocar o PRÓPRIO
  // papel, mesmo estando com um cargo local diferente (ex.: um DEV testando
  // "gestor" e depois voltando a "dev") — verificado ao vivo no TradeSpot,
  // nunca pelo campo local `department`, que é editável por quem tem
  // permissão e por isso não pode ser fonte de autoprivilégio. Essa exceção
  // só cobre o campo `role`; qualquer outro campo alterado ao mesmo tempo
  // exige DEV/ADMIN normalmente.
  async execute(id: string, dto: UpdateUserDto, requester?: UpdateUserRequester) {
    const existing = await this.usersRepository.findById(id);
    if (!existing) throw new NotFoundException('Usuário não encontrado');

    const canManage = !!requester && USER_MANAGER_ROLES.includes(requester.role);

    if (!canManage) {
      const isSelf = requester?.id === id;
      const onlyRoleChanging =
        dto.role !== undefined &&
        dto.password === undefined &&
        (dto.name === undefined || dto.name === existing.name) &&
        (dto.email === undefined || dto.email === existing.email) &&
        (dto.department === undefined || dto.department === existing.department) &&
        (dto.phone === undefined || dto.phone === existing.phone) &&
        (dto.ddi === undefined || dto.ddi === existing.ddi) &&
        (dto.isActive === undefined || dto.isActive === (existing.status === 'ACTIVE'));

      const spotUser =
        isSelf && onlyRoleChanging ? await this.spotUserLookupService.lookup(existing.email) : null;
      const isTei = spotUser?.department?.toUpperCase() === 'TEI';

      if (!isSelf || !onlyRoleChanging || !isTei) {
        throw new ForbiddenException('Acesso negado: permissão insuficiente');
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
