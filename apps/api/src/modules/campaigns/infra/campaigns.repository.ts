import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class CampaignsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // `onlyActive` filtra pelas campanhas com período vigente hoje — usado pelo
  // seletor de campanha na criação de negociação, pra não oferecer campanhas
  // expiradas/futuras/desativadas como opção.
  findAll(onlyActive?: boolean) {
    const now = new Date();
    const where: any = { deletedAt: null };
    if (onlyActive) {
      where.isActive = true;
      where.startDate = { lte: now };
      where.endDate = { gte: now };
    }
    return this.prisma.campaign.findMany({ where, orderBy: { startDate: 'desc' } });
  }

  findById(id: string) {
    return this.prisma.campaign.findFirst({ where: { id, deletedAt: null } });
  }

  create(data: any) {
    return this.prisma.campaign.create({ data });
  }

  update(id: string, data: any) {
    return this.prisma.campaign.update({ where: { id }, data });
  }

  softDelete(id: string) {
    return this.prisma.campaign.update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
