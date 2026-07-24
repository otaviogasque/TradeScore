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
    link?: string,
  ): Promise<void> {
    const managers = await (this.prisma.user as any).findMany({
      where: { role: { in: roles }, deletedAt: null },
      select: { id: true },
    });
    await Promise.all(
      managers.map((u: { id: string }) =>
        this.notificationsRepository.create({ userId: u.id, type, title, message, link }),
      ),
    );
  }

  /**
   * Notifica os LÍDERES ativos de um setor (department ~ sector, isSectorLead=true).
   * Retorna quantos foram notificados — o chamador pode usar isso para decidir um
   * fallback (ex: avisar os gestores em geral quando o setor não tem líder).
   */
  async notifySectorLeads(
    type: string,
    title: string,
    message: string,
    sector: string,
    link?: string,
  ): Promise<number> {
    const leads = await (this.prisma.user as any).findMany({
      where: {
        isSectorLead: true,
        status: 'ACTIVE',
        deletedAt: null,
        department: { contains: sector, mode: 'insensitive' },
      },
      select: { id: true },
    });
    await Promise.all(
      leads.map((u: { id: string }) =>
        this.notificationsRepository.create({ userId: u.id, type, title, message, link }),
      ),
    );
    return leads.length;
  }
}
