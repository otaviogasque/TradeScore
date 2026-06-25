import { Module } from '@nestjs/common';
import { NotificationsController } from './presentation/notifications.controller';
import { CreateNotificationsUseCase } from './application/create-notifications.use-case';
import { ListNotificationsUseCase } from './application/list-notifications.use-case';
import { MarkNotificationReadUseCase } from './application/mark-notification-read.use-case';
import { NotificationsRepository } from './infra/notifications.repository';
import { NotificationsService } from './application/notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [CreateNotificationsUseCase, ListNotificationsUseCase, MarkNotificationReadUseCase, NotificationsRepository, NotificationsService],
  exports: [NotificationsRepository, NotificationsService],
})
export class NotificationsModule {}
