/**
 * Sync de usuários — sistema externo (TradeSpot / Supabase) → TradeScore
 *
 * Como executar:
 *   npm run sync:users                    (one-shot)
 *   npx ts-node src/scripts/sync-users.ts
 *
 * Este script é um wrapper de linha de comando sobre a mesma lógica usada pelo
 * endpoint de cron (SyncSpotUsersUseCase) — mantém uma única fonte de verdade
 * pra não haver divergência entre o sync manual e o automático.
 *
 * Variáveis de ambiente necessárias em apps/api/.env:
 *   SOURCE_SUPABASE_URL=https://<project>.supabase.co
 *   SOURCE_SUPABASE_KEY=<service_role key>   ← use service_role, não a anon key
 */

import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';
import { SyncSpotUsersUseCase } from '../modules/users/application/sync-spot-users.use-case';
import { TtlCacheService } from '../shared/cache/ttl-cache.service';

async function main(): Promise<void> {
  if (!process.env.SOURCE_SUPABASE_URL || !process.env.SOURCE_SUPABASE_KEY) {
    console.error(
      'ERRO: defina SOURCE_SUPABASE_URL e SOURCE_SUPABASE_KEY no .env antes de executar.',
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    console.log('🔄  Iniciando sincronização de usuários...\n');
    // Cache descartável: script roda num processo próprio, sem servidor HTTP
    // vivo pra invalidar — irrelevante aqui, só satisfaz o construtor.
    const useCase = new SyncSpotUsersUseCase(prisma as any, new TtlCacheService());
    const result = await useCase.execute();

    console.log('─────────────────────────────────────');
    console.log('✅  Sincronização concluída\n');
    console.log(`   Criados    : ${result.created}`);
    console.log(`   Atualizados: ${result.updated}`);
    console.log(`   Ignorados  : ${result.skipped}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('\n💥  Falha fatal:', err instanceof Error ? err.message : err);
  process.exit(1);
});
