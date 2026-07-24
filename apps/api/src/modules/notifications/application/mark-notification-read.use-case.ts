import { Injectable, NotFoundException } from '@nestjs/common';
import { NotificationsRepository } from '../infra/notifications.repository';

@Injectable()
export class MarkNotificationReadUseCase {
  constructor(private readonly notificationsRepository: NotificationsRepository) {}

  // userId: dono autenticado da requisição — marca como lida só se a
  // notificação for dele (ver NotificationsRepository.markAsRead).
  async markOne(id: string, userId: string): Promise<void> {
    const updated = await this.notificationsRepository.markAsRead(id, userId);
    if (!updated) throw new NotFoundException('Notificação não encontrada');
  }

  markAll(userId: string) {
    return this.notificationsRepository.markAllAsRead(userId);
  }
}
