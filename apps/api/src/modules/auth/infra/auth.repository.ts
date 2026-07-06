import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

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

  async findOrCreateBySaml(email: string, name: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) return existing;
    // New SAML users start as INACTIVE — an admin must activate them before first access.
    return this.prisma.user.create({
      data: { email, name, passwordHash: '', role: 'OPERATOR', status: 'INACTIVE' },
    });
  }
}
