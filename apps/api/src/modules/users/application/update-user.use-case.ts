import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UsersRepository } from '../infra/users.repository';
import { ROLE_TO_PRISMA, toUserResponse } from '../domain/users.entity';
import { UpdateUserDto } from '../presentation/update-user.dto';
import { RhUserLookupService } from '../../auth/infra/rh-user-lookup.service';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { JWT_USER_CACHE_PREFIX } from '../../auth/infra/jwt.strategy';

export interface UpdateUserRequester {
  id: string;
  role: string;
}

const USER_MANAGER_ROLES = ['DEV', 'ADMIN'];

@Injectable()
export class UpdateUserUseCase {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly userDirectory: RhUserLookupService,
    private readonly cache: TtlCacheService,
  ) {}

  // Editar qualquer usuário (papel, permissões ou dados) é exclusivo de
  // DEV/ADMIN — Gestor e Operador só visualizam a lista (ver
  // PermissionsGuard/RolesGuard nas rotas de create/delete/permissions).
  //
  // Exceção: alguém do setor TEI no TradeSpot pode sempre trocar o PRÓPRIO
  // papel, mesmo estando com um cargo local diferente (ex.: um DEV testando
  // "gestor" e depois voltando a "dev") — verificado ao vivo no TradeSpot,
  // nunca pelo campo local `department`, que é editável por quem tem
  // permissão e por isso não pode ser fonte de autoprivilégio.
  //
  // Não exigimos "só o campo role mudou" — o formulário sempre reenvia
  // ddi/phone/department/isActive com o valor atual da tela (que pode não
  // bater 1:1 com o que está salvo, ex.: DDI default vs coluna null), e isso
  // negava a troca de papel por engano mesmo sem nenhuma mudança real.
  async execute(id: string, dto: UpdateUserDto, requester?: UpdateUserRequester) {
    const existing = await this.usersRepository.findById(id);
    if (!existing) throw new NotFoundException('Usuário não encontrado');

    const canManage = !!requester && USER_MANAGER_ROLES.includes(requester.role);

    if (!canManage) {
      const isSelf = requester?.id === id;
      const isRoleChangeAttempt = dto.role !== undefined;

      const spotResult =
        isSelf && isRoleChangeAttempt ? await this.userDirectory.lookup(existing.email) : null;
      const isTei = spotResult?.found === true && spotResult.user.department?.toUpperCase() === 'TEI';

      if (!isSelf || !isRoleChangeAttempt || !isTei) {
        throw new ForbiddenException('Acesso negado: permissão insuficiente');
      }
    }

    // Promover a DEV é só de DEV (o DTO já dizia isso, mas nada checava — achado
    // da auditoria de 21/12/2026): um ADMIN conseguia se dar o papel DEV. Só a
    // promoção conta: o formulário reenvia o papel atual, então ADMIN editando
    // nome/telefone de quem já é DEV continua passando.
    const isPromotionToDev = dto.role === 'dev' && existing.role !== 'DEV';
    if (canManage && isPromotionToDev && requester?.role !== 'DEV') {
      throw new ForbiddenException('Apenas DEV pode atribuir o papel DEV');
    }

    const data: any = {};
    // Na exceção TEI (canManage=false), SÓ o papel pode ser alterado — mesmo que
    // o formulário reenvie os demais campos (department/ddi/phone/isActive/email)
    // com o valor atual da tela. Sem essa restrição, um TEI desativado por um
    // admin conseguia colar `isActive: true` no mesmo request da troca de papel
    // e reverter a própria desativação sozinho.
    if (canManage) {
      if (dto.name) data.name = dto.name;
      if (dto.email) data.email = dto.email;
      if (dto.department !== undefined) data.department = dto.department;
      if (dto.phone !== undefined) data.phone = dto.phone;
      if (dto.ddi !== undefined) data.ddi = dto.ddi;
      if (dto.isActive !== undefined) data.status = dto.isActive ? 'ACTIVE' : 'INACTIVE';
      // Mesma exceção de papel/permissões: taxa de comissão só é editável por
      // quem gerencia usuários (DEV/ADMIN), nunca pela auto-restauração TEI.
      if (dto.commissionRate !== undefined) data.commissionRate = dto.commissionRate;
    }
    if (dto.role) data.role = ROLE_TO_PRISMA[dto.role];

    const updated = await this.usersRepository.update(id, data);
    // Papel/status mudaram — o cache de 30s do JwtStrategy não pode continuar
    // valendo pro request seguinte desse usuário.
    this.cache.invalidate(`${JWT_USER_CACHE_PREFIX}${id}`);
    return toUserResponse(updated);
  }
}
