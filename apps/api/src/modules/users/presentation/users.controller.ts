import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { CreateUsersUseCase } from '../application/create-users.use-case';
import { ListUsersUseCase } from '../application/list-users.use-case';
import { GetUserUseCase } from '../application/get-user.use-case';
import { UpdateUserUseCase } from '../application/update-user.use-case';
import { DeleteUserUseCase } from '../application/delete-user.use-case';
import { CreateUserDto } from './create-user.dto';
import { UpdateUserDto } from './update-user.dto';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('users')
export class UsersController {
  constructor(
    private readonly createUsersUseCase: CreateUsersUseCase,
    private readonly listUsersUseCase: ListUsersUseCase,
    private readonly getUserUseCase: GetUserUseCase,
    private readonly updateUserUseCase: UpdateUserUseCase,
    private readonly deleteUserUseCase: DeleteUserUseCase,
  ) {}

  @Get()
  @Roles('ADMIN', 'DEV', 'MANAGER')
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
  @Roles('ADMIN', 'DEV', 'MANAGER')
  get(@Param('id') id: string) {
    return this.getUserUseCase.execute(id);
  }

  @Post()
  @Roles('ADMIN', 'DEV', 'MANAGER')
  create(@Body() dto: CreateUserDto) {
    return this.createUsersUseCase.execute(dto);
  }

  @Put(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.updateUserUseCase.execute(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'DEV')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteUserUseCase.execute(id);
  }
}

