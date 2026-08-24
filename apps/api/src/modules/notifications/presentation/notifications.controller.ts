import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { ListNotificationsUseCase } from '../application/list-notifications.use-case';
import { CreateNotificationsUseCase } from '../application/create-notifications.use-case';
import { MarkNotificationReadUseCase } from '../application/mark-notification-read.use-case';
import { CreateNotificationDto } from './create-notification.dto';

@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly listNotificationsUseCase: ListNotificationsUseCase,
    private readonly createNotificationsUseCase: CreateNotificationsUseCase,
    private readonly markNotificationReadUseCase: MarkNotificationReadUseCase,
  ) {}

  @Get()
  list(
    @CurrentUser() user: { id: string },
    @Query('unread') unread?: string,
  ) {
    return this.listNotificationsUseCase.execute(user.id, unread === 'true');
  }

  @Patch(':id/read')
  markAsRead(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.markNotificationReadUseCase.markOne(id, user.id);
  }

  @Patch('read-all')
  markAllAsRead(@CurrentUser() user: { id: string }) {
    return this.markNotificationReadUseCase.markAll(user.id);
  }

  // Não usado por nenhum fluxo do app hoje (notificações internas são criadas
  // via NotificationsService, direto no backend) — restrito a ADMIN/DEV porque,
  // sem isso, qualquer usuário autenticado podia forjar notificação (título/
  // mensagem livres) para qualquer outro usuário do sistema.
  @Post()
  @Roles('ADMIN', 'DEV')
  create(@Body() dto: CreateNotificationDto) {
    return this.createNotificationsUseCase.execute(dto);
  }
}
