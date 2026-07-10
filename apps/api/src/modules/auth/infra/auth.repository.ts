import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { SpotUserLookupService } from './spot-user-lookup.service';

@Injectable()
export class AuthRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spotUserLookupService: SpotUserLookupService,
  ) {}

  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  saveRefreshTokenHash(userId: string, hash: string | null) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash: hash },
    });
  }

  // TradeSpot é a fonte de verdade pra role/setor/status — consultado a cada login
  // e espelhado na tabela local (necessária pra FK de negociações/devedores e pro JWT).
  async findOrCreateBySaml(email: string, name: string) {
    const spotUser = await this.spotUserLookupService.lookup(email);
    const existing = await this.prisma.user.findUnique({ where: { email } });

    if (spotUser) {
      const data = {
        name: spotUser.name,
        role: spotUser.role,
        status: spotUser.status,
        department: spotUser.department,
      };
      if (existing) return this.prisma.user.update({ where: { email }, data });
      return this.prisma.user.create({ data: { email, passwordHash: '', ...data } });
    }

    // Sem correspondência no Spot: mantém o registro local existente como está;
    // se for a primeira vez, entra INACTIVE até alguém confirmar o vínculo.
    if (existing) return existing;
    return this.prisma.user.create({
      data: { email, name, passwordHash: '', role: 'OPERATOR', status: 'INACTIVE' },
    });
  }
}
