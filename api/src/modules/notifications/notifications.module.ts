import { Module } from '@nestjs/common';
import { NotificationsController } from './presentation/notifications.controller';
import { CreateNotificationUseCase } from './application/create-notification.use-case';

@Module({
    controllers: [NotificationsController],
    providers: [CreateNotificationUseCase],
    exports: [CreateNotificationUseCase],
})
export class NotificationsModule { }