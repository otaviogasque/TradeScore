import { Injectable, Logger } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { UserRole } from '@prisma/client';
import { resolveRole, resolveStatus } from '../../../scripts/resolve-role';

export interface SpotUserInfo {
  name: string;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE';
  department: string | null;
}

// Consulta o TradeSpot (Supabase de origem) ao vivo, a cada login — é a fonte de
// verdade pra role/setor/status do usuário. A tabela local `users` do TradeScore
// nunca é a origem desses dados, só um espelho mínimo necessário pra FK e JWT.
@Injectable()
export class SpotUserLookupService {
  private readonly logger = new Logger(SpotUserLookupService.name);

  async lookup(email: string): Promise<SpotUserInfo | null> {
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
