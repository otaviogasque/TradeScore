import { Injectable } from '@nestjs/common';
import { NotificationsRepository } from '../infra/notifications.repository';

@Injectable()
export class ListNotificationsUseCase {
  constructor(private readonly notificationsRepository: NotificationsRepository) {}

  async execute(userId: string, onlyUnread?: boolean) {
    return this.notificationsRepository.findAllByUser(userId, onlyUnread);
  }
}
