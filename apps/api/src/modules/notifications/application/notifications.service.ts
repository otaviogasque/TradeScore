import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { NotificationsRepository } from '../infra/notifications.repository';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly notificationsRepository: NotificationsRepository,
    private readonly prisma: PrismaService,
  ) {}

  async notifyManagers(
    type: string,
    title: string,
    message: string,
    roles: string[] = ['ADMIN', 'MANAGER'],
  ): Promise<void> {
    const managers = await (this.prisma.user as any).findMany({
      where: { role: { in: roles }, deletedAt: null },
      select: { id: true },
    });
    await Promise.all(
      managers.map((u: { id: string }) =>
        this.notificationsRepository.create({ userId: u.id, type, title, message }),
      ),
    );
  }
}
