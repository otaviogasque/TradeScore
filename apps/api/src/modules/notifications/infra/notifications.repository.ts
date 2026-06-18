import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAllByUser(userId: string, onlyUnread?: boolean) {
    const where: any = { userId, deletedAt: null };
    if (onlyUnread) where.read = false;
    return (this.prisma.notification as any).findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  markAsRead(id: string) {
    return this.prisma.notification.update({ where: { id }, data: { read: true } });
  }

  markAllAsRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
  }

  create(data: any) {
    return this.prisma.notification.create({ data });
  }

  softDelete(id: string) {
    return (this.prisma.notification as any).update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
