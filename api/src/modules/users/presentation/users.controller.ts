import { Controller, Get, Post, Put, Param, Body, UseGuards } from '@nestjs/common';
import { CreateUserUseCase } from '../application/create-user.use-case';
import { ListUsersUseCase } from '../application/list-users.use-case';
import { UpdateUserUseCase } from '../application/update-user.use-case';
import { CreateUserDto, UpdateUserDto } from './users.dto';
import { JwtAuthGuard } from '../../auth/presentation/auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
    constructor(
        private readonly createUseCase: CreateUserUseCase,
        private readonly listUseCase: ListUsersUseCase,
        private readonly updateUseCase: UpdateUserUseCase,
    ) { }

    @Get()
    @Roles('admin', 'gestor')
    findAll() {
        return this.listUseCase.execute();
    }

    @Post()
    @Roles('admin')
    create(@Body() dto: CreateUserDto) {
        return this.createUseCase.execute(dto);
    }

    @Put(':id')
    @Roles('admin')
    update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
        return this.updateUseCase.execute(id, dto);
    }
}