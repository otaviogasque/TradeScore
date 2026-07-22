import { Injectable, Logger } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { resolveRole, resolveStatus } from '../../../scripts/resolve-role';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { JWT_USER_CACHE_PREFIX } from '../../auth/infra/jwt.strategy';

interface SpotUser {
  id: string;
  name: string;
  email: string;
  sector: string | null;
  role: string;
}

export interface SyncSpotUsersResult {
  created: number;
  updated: number;
  skipped: number;
}

// Sync de usuários — TradeSpot (Supabase) → TradeScore. Puxa apenas usuários; devedores
// e negociações nunca vêm do Spot, são exclusivos do TradeScore.
@Injectable()
export class SyncSpotUsersUseCase {
  private readonly logger = new Logger(SyncSpotUsersUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: TtlCacheService,
  ) {}

  async execute(): Promise<SyncSpotUsersResult> {
    const sourceUrl = process.env.SOURCE_SUPABASE_URL;
    const sourceKey = process.env.SOURCE_SUPABASE_KEY;
    if (!sourceUrl || !sourceKey) {
      throw new Error('SOURCE_SUPABASE_URL / SOURCE_SUPABASE_KEY não configurados');
    }

    const supabase = createClient(sourceUrl, sourceKey);
    const { data: sourceUsers, error } = await supabase
      .from('user')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) throw new Error(`Falha ao buscar usuários do Spot: ${error.message}`);
    if (!sourceUsers?.length) return { created: 0, updated: 0, skipped: 0 };

    const valid: SpotUser[] = [];
    let skipped = 0;
    for (const raw of sourceUsers as SpotUser[]) {
      if (!raw.email?.trim()) skipped++;
      else valid.push(raw);
    }

    const validEmails = valid.map((u) => u.email.trim().toLowerCase());
    const existing = await this.prisma.user.findMany({
      where: { email: { in: validEmails } },
      select: { email: true },
    });
    const existingSet = new Set(existing.map((u) => u.email));

    const records = valid.map((raw) => {
      const email = raw.email.trim().toLowerCase();
      return {
        email,
        name: raw.name?.trim() || email,
        role: resolveRole(email, raw.sector, raw.role),
        status: resolveStatus(email),
        department: raw.sector ?? null,
        isNew: !existingSet.has(email),
        passwordHash: undefined as string | undefined,
      };
    });

    const placeholderHash = await bcrypt.hash(randomUUID(), 10);
    await Promise.all(
      records
        .filter((r) => r.isNew)
        .map(async (r) => {
          r.passwordHash = await bcrypt.hash(randomUUID(), 10);
        }),
    );
    records.filter((r) => !r.isNew).forEach((r) => { r.passwordHash = placeholderHash; });

    await this.prisma.$transaction(
      records.map((r) =>
        this.prisma.user.upsert({
          where: { email: r.email },
          update: { name: r.name, role: r.role, status: r.status, department: r.department },
          create: {
            email: r.email,
            name: r.name,
            role: r.role,
            status: r.status,
            department: r.department,
            passwordHash: r.passwordHash!,
          },
        }),
      ),
    );

    // Sync em lote pode mudar papel/status de qualquer usuário existente de
    // uma vez — mais simples e seguro invalidar o prefixo inteiro do que
    // rastrear quais ids de fato mudaram.
    this.cache.invalidate(JWT_USER_CACHE_PREFIX);

    const created = records.filter((r) => r.isNew).length;
    const updated = records.filter((r) => !r.isNew).length;
    this.logger.log(`Sync Spot→TradeScore: ${created} criados, ${updated} atualizados, ${skipped} ignorados`);

    return { created, updated, skipped };
  }
}
