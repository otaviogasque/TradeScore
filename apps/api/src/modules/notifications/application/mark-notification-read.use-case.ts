import { Injectable } from '@nestjs/common';
import { NotificationsRepository } from '../infra/notifications.repository';

@Injectable()
export class MarkNotificationReadUseCase {
  constructor(private readonly notificationsRepository: NotificationsRepository) {}

  markOne(id: string) {
    return this.notificationsRepository.markAsRead(id);
  }

  markAll(userId: string) {
    return this.notificationsRepository.markAllAsRead(userId);
  }
}
