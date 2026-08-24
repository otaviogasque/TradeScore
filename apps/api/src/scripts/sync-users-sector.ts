/**
 * Sync ESCOPADO de usuários por setor — TradeSpot (Supabase) → TradeScore
 *
 * Diferente de sync-users.ts (que traz TODOS os usuários), este importa apenas
 * os usuários de um setor específico, sem tocar em ninguém de fora dele.
 * Reaproveita exatamente a mesma lógica (SyncSpotUsersUseCase) — única fonte de
 * verdade de mapeamento de papel/status e do upsert por email.
 *
 * Como executar (em apps/api):
 *   npm run sync:users:sector -- Cobrança
 *   npx ts-node -r tsconfig-paths/register src/scripts/sync-users-sector.ts Cobrança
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
  // Aceita setor com espaços: `-- Setor Com Espaço`
  const sector = process.argv.slice(2).join(' ').trim();
  if (!sector) {
    console.error('ERRO: informe o setor. Ex.: npm run sync:users:sector -- Cobrança');
    process.exit(1);
  }
  if (!process.env.SOURCE_SUPABASE_URL || !process.env.SOURCE_SUPABASE_KEY) {
    console.error(
      'ERRO: defina SOURCE_SUPABASE_URL e SOURCE_SUPABASE_KEY no .env antes de executar.',
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    console.log(`🔄  Sincronizando usuários do setor "${sector}"...\n`);
    // Cache descartável: script roda num processo próprio, sem servidor HTTP
    // vivo pra invalidar — irrelevante aqui, só satisfaz o construtor.
    const useCase = new SyncSpotUsersUseCase(prisma as any, new TtlCacheService());
    const result = await useCase.execute(sector);

    console.log('─────────────────────────────────────');
    console.log(`✅  Sincronização do setor "${sector}" concluída\n`);
    console.log(`   Criados    : ${result.created}`);
    console.log(`   Atualizados: ${result.updated}`);
    console.log(`   Ignorados  : ${result.skipped}`);
    if (result.created + result.updated === 0) {
      console.log('\n⚠️  Nenhum usuário encontrado para esse setor no TradeSpot.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('\n💥  Falha fatal:', err instanceof Error ? err.message : err);
  process.exit(1);
});
