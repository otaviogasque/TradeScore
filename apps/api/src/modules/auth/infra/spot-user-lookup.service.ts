import { Injectable, Logger } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { UserRole } from '@prisma/client';
import { resolveRole, resolveStatus } from '../../../scripts/resolve-role';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

export interface SpotUserInfo {
  name: string;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE';
  department: string | null;
}

const LOOKUP_CACHE_TTL_MS = 2 * 60_000;

// Consulta o TradeSpot (Supabase de origem) — é a fonte de verdade pra
// role/setor/status do usuário. A tabela local `users` do TradeScore nunca é a
// origem desses dados, só um espelho mínimo necessário pra FK e JWT.
//
// Cacheado por 2min: essa consulta roda em TODO login (SAML/session-login) e
// em toda troca de papel de quem não é DEV/ADMIN (exceção TEI em
// UpdateUserUseCase) — sem cache, um usuário ativo gera uma chamada externa
// ao TradeSpot por request, o que soma egress e latência à toa. 2min é um
// atraso aceitável pra uma mudança de setor/role lá refletir aqui.
@Injectable()
export class SpotUserLookupService {
  private readonly logger = new Logger(SpotUserLookupService.name);

  constructor(private readonly cache: TtlCacheService) {}

  lookup(email: string): Promise<SpotUserInfo | null> {
    return this.cache.getOrSet(`spot-user:${email.toLowerCase()}`, LOOKUP_CACHE_TTL_MS, () => this.lookupLive(email));
  }

  private async lookupLive(email: string): Promise<SpotUserInfo | null> {
    const sourceUrl = process.env.SOURCE_SUPABASE_URL;
    const sourceKey = process.env.SOURCE_SUPABASE_KEY;
    if (!sourceUrl || !sourceKey) {
      this.logger.warn('SOURCE_SUPABASE_URL / SOURCE_SUPABASE_KEY não configurados — usando apenas dados locais');
      return null;
    }

    const supabase = createClient(sourceUrl, sourceKey);
    const { data, error } = await supabase
      .from('user')
      .select('name, sector, role')
      .ilike('email', email)
      .maybeSingle();

    if (error) {
      this.logger.error(`Falha ao consultar TradeSpot para ${email}: ${error.message}`);
      return null;
    }
    if (!data) return null;

    return {
      name: data.name?.trim() || email,
      role: resolveRole(email, data.sector, data.role),
      status: resolveStatus(email),
      department: data.sector ?? null,
    };
  }
}
