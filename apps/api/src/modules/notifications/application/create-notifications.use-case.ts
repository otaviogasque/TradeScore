import { Injectable } from '@nestjs/common';
import { NotificationsRepository } from '../infra/notifications.repository';
import { CreateNotificationDto } from '../presentation/notifications.dto';

@Injectable()
export class CreateNotificationsUseCase {
  constructor(private readonly notificationsRepository: NotificationsRepository) {}

  async execute(dto: CreateNotificationDto) {
    return this.notificationsRepository.create(dto);
  }
}
