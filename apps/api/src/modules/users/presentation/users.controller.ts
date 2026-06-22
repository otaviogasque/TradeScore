import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { CreateUsersUseCase } from '../application/create-users.use-case';
import { ListUsersUseCase } from '../application/list-users.use-case';
import { GetUserUseCase } from '../application/get-user.use-case';
import { UpdateUserUseCase } from '../application/update-user.use-case';
import { DeleteUserUseCase } from '../application/delete-user.use-case';
import { CreateUserDto } from './create-user.dto';
import { UpdateUserDto } from './update-user.dto';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Roles('ADMIN')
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
  list() {
    return this.listUsersUseCase.execute();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.getUserUseCase.execute(id);
  }

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.createUsersUseCase.execute(dto);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.updateUserUseCase.execute(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteUserUseCase.execute(id);
  }
}

