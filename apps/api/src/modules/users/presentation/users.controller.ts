import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { CreateUsersUseCase } from '../application/create-users.use-case';
import { ListUsersUseCase } from '../application/list-users.use-case';
import { GetUserUseCase } from '../application/get-user.use-case';
import { UpdateUserUseCase } from '../application/update-user.use-case';
import { DeleteUserUseCase } from '../application/delete-user.use-case';
import { CreateUserDto } from './create-user.dto';
import { UpdateUserDto } from './update-user.dto';
import { UpdateUserPermissionsDto } from './update-user-permissions.dto';
import { UpdateUserPermissionsUseCase } from '../application/update-user-permissions.use-case';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';

@Controller('users')
export class UsersController {
  constructor(
    private readonly createUsersUseCase: CreateUsersUseCase,
    private readonly listUsersUseCase: ListUsersUseCase,
    private readonly getUserUseCase: GetUserUseCase,
    private readonly updateUserUseCase: UpdateUserUseCase,
    private readonly deleteUserUseCase: DeleteUserUseCase,
    private readonly updateUserPermissionsUseCase: UpdateUserPermissionsUseCase,
  ) {}

  @Get()
  @RequirePermission('manage_users')
  list(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    const p = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit ?? '25', 10) || 25));
    const q = search?.trim().slice(0, 100) || undefined;
    return this.listUsersUseCase.execute(p, l, q);
  }

  @Get(':id')
  @RequirePermission('manage_users')
  get(@Param('id') id: string) {
    return this.getUserUseCase.execute(id);
  }

  @Post()
  @Roles('ADMIN', 'DEV')
  create(@Body() dto: CreateUserDto) {
    return this.createUsersUseCase.execute(dto);
  }

  // Sem @Roles aqui de propósito — Gestor/Operador editando a própria conta
  // (ex.: setor TEI restaurando o próprio papel) precisa chegar até o use
  // case pra passar pela checagem ao vivo no TradeSpot. A autorização real
  // (DEV/ADMIN têm acesso total; qualquer outro só o próprio papel, só se
  // for TEI) fica inteira em UpdateUserUseCase.execute().
  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() requester: { id: string; role: string },
  ) {
    return this.updateUserUseCase.execute(id, dto, requester);
  }

  @Delete(':id')
  @Roles('ADMIN', 'DEV')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteUserUseCase.execute(id);
  }

  // Só DEV/ADMIN — exceção por usuário às 6 ações granulares (ver
  // apps/api/src/modules/users/domain/user-permissions.ts). Gestor/Operador
  // continuam vendo o efeito (effectivePermissions em toUserResponse), mas
  // não editam.
  @Put(':id/permissions')
  @Roles('ADMIN', 'DEV')
  updatePermissions(@Param('id') id: string, @Body() dto: UpdateUserPermissionsDto) {
    return this.updateUserPermissionsUseCase.execute(id, dto);
  }
}

