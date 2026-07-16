import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateAuditUseCase } from '../application/create-audit.use-case';
import { ListAuditUseCase } from '../application/list-audit.use-case';
import { CreateAuditDto } from './create-audit.dto';

@UseGuards(JwtAuthGuard)
@Controller('audit')
export class AuditController {
  constructor(
    private readonly createAuditUseCase: CreateAuditUseCase,
    private readonly listAuditUseCase: ListAuditUseCase,
  ) {}

  @Get()
  @Roles('ADMIN', 'DEV', 'MANAGER')
  list(@Query('userId') userId?: string, @Query('module') module?: string) {
    return this.listAuditUseCase.execute(userId, module);
  }

  @Post()
  create(@Body() dto: CreateAuditDto, @CurrentUser() user: { id: string }) {
    return this.createAuditUseCase.execute(dto, user.id);
  }
}
