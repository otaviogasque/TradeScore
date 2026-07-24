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

  // Escopado por userId — sem isso, qualquer usuário autenticado conseguia
  // marcar como lida (e a resposta vazava o conteúdo de) notificação de
  // QUALQUER outro usuário, só sabendo/enumerando o id (IDOR). updateMany com
  // where incluindo userId garante atomicamente que só atualiza se for dona.
  async markAsRead(id: string, userId: string): Promise<boolean> {
    const { count } = await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { read: true },
    });
    return count > 0;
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
