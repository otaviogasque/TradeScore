import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ListUsersUseCase } from '../application/list-users.use-case';
import { GetUserUseCase } from '../application/get-user.use-case';
import { UpdateUserUseCase } from '../application/update-user.use-case';
import { DeleteUserUseCase } from '../application/delete-user.use-case';
import { UpdateUserDto } from './update-user.dto';
import { UpdateUserPermissionsDto } from './update-user-permissions.dto';
import { UpdateUserPermissionsUseCase } from '../application/update-user-permissions.use-case';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Public } from '../../../shared/decorators/public.decorator';
import { CronAuthGuard } from '../../../shared/guards/cron-auth.guard';
import { SyncRhUsersUseCase } from '../application/sync-rh-users.use-case';
import { SemTimeout } from '../../../shared/decorators/sem-timeout.decorator';

@Controller('users')
export class UsersController {
  constructor(
    private readonly listUsersUseCase: ListUsersUseCase,
    private readonly getUserUseCase: GetUserUseCase,
    private readonly updateUserUseCase: UpdateUserUseCase,
    private readonly deleteUserUseCase: DeleteUserUseCase,
    private readonly updateUserPermissionsUseCase: UpdateUserPermissionsUseCase,
    private readonly syncRhUsersUseCase: SyncRhUsersUseCase,
  ) {}

  /**
   * Chamado pelo agendador da Vercel (ver vercel.json). Cria e corrige as
   * contas de quem tem acesso pelo RH — é o que faz alguém recém-liberado
   * aparecer na tela de usuários sem precisar logar antes.
   *
   * NÃO desativa ninguém, de propósito: o corte de quem perdeu acesso é uma
   * decisão explícita (POST abaixo com `desativar`), não algo que um agendador
   * faça sozinho às 6h da manhã. Quem sai do RH continua sendo barrado no login
   * pelo findOrCreateBySaml.
   *
   * GET apesar de escrever porque o agendador da Vercel só emite GET — quem
   * protege é o CronAuthGuard.
   */
  @Get('sync-rh/cron')
  @Public()
  @UseGuards(CronAuthGuard)
  @SemTimeout()
  @HttpCode(200)
  syncRhFromCron() {
    return this.syncRhUsersUseCase.execute({ desativarSemAcesso: false });
  }

  /** Disparo manual. `?desativar=true` também aplica o corte de quem perdeu acesso. */
  @Post('sync-rh')
  @Roles('ADMIN', 'DEV')
  @SemTimeout()
  @HttpCode(200)
  syncRh(@Query('desativar') desativar?: string) {
    return this.syncRhUsersUseCase.execute({ desativarSemAcesso: desativar === 'true' });
  }

  @Get()
  @RequirePermission('view_users')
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
  @RequirePermission('view_users')
  get(@Param('id') id: string) {
    return this.getUserUseCase.execute(id);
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

