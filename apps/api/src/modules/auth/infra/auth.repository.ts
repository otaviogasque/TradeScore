import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { SpotUserInfo } from './spot-user-lookup.service';
import { RhUserLookupService } from './rh-user-lookup.service';

@Injectable()
export class AuthRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userDirectory: RhUserLookupService,
  ) {}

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
    const result = await this.userDirectory.lookup(email);
    const existing = await this.prisma.user.findUnique({ where: { email } });

    if (result.found) {
      // result.user sempre vem preenchido quando found=true (ver lookupLive) —
      // acesso direto em vez de depender de narrowing de union (o projeto roda
      // com strictNullChecks:false, que enfraquece isso).
      const spotUser = result.user as SpotUserInfo;
      const data = {
        name: spotUser.name,
        role: spotUser.role,
        status: spotUser.status,
        department: spotUser.department,
        // Só entra quando a fonte informa — ver SpotUserInfo.isSectorLead.
        ...(spotUser.isSectorLead !== undefined ? { isSectorLead: spotUser.isSectorLead } : {}),
      };
      if (existing) return this.prisma.user.update({ where: { email }, data });
      return this.prisma.user.create({ data: { email, passwordHash: '', ...data } });
    } else if (result.reason === 'not_found') {
      // Consulta ao Spot funcionou e confirmou: esse e-mail não existe mais lá
      // (removido/renomeado) — desativa o espelho local. Sem isso, alguém
      // removido do Spot continuava logando indefinidamente com o status
      // ACTIVE antigo, já que esse ramo antes tratava "não encontrado" e
      // "erro/config ausente" do mesmo jeito (mantém como está).
      if (existing) {
        if (existing.status === 'INACTIVE') return existing;
        return this.prisma.user.update({ where: { email }, data: { status: 'INACTIVE' } });
      }
      return this.prisma.user.create({
        data: { email, name, passwordHash: '', role: 'OPERATOR', status: 'INACTIVE' },
      });
    } else {
      // 'unavailable' (config ausente ou erro na consulta): não há confirmação
      // nenhuma sobre o estado real no Spot — mantém o registro local como está
      // (fail-open intencional só neste caso específico, pra uma instabilidade
      // transitória do Spot não travar todo mundo fora do sistema).
      if (existing) return existing;
      return this.prisma.user.create({
        data: { email, name, passwordHash: '', role: 'OPERATOR', status: 'INACTIVE' },
      });
    }
  }
}
