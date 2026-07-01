/**
 * Sync de usuários — sistema externo (Supabase) → TradeScore
 *
 * Como executar:
 *   npm run sync:users                    (one-shot)
 *   npx ts-node src/scripts/sync-users.ts
 *
 * Variáveis de ambiente necessárias em apps/api/.env:
 *   SOURCE_SUPABASE_URL=https://<project>.supabase.co
 *   SOURCE_SUPABASE_KEY=<service_role key>   ← use service_role, não a anon key
 */

import 'reflect-metadata';
import { createClient } from '@supabase/supabase-js';
import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';

// ─── Configuração ─────────────────────────────────────────────────────────────

const SOURCE_URL = process.env.SOURCE_SUPABASE_URL;
const SOURCE_KEY = process.env.SOURCE_SUPABASE_KEY;

if (!SOURCE_URL || !SOURCE_KEY) {
  console.error(
    'ERRO: defina SOURCE_SUPABASE_URL e SOURCE_SUPABASE_KEY no .env antes de executar.'
  );
  process.exit(1);
}

// ─── Mapeamento de perfis ──────────────────────────────────────────────────────

/**
 * Adapte este mapa conforme os roles da sua organização.
 * Roles do sistema externo → UserRole do TradeScore (ADMIN | MANAGER | OPERATOR)
 */
const ROLE_MAP: Record<string, UserRole> = {
  Admin:       UserRole.ADMIN,
  Dev:         UserRole.ADMIN,
  Líder:       UserRole.MANAGER,
  'Co-Líder':  UserRole.MANAGER,
  Colaborador: UserRole.OPERATOR,
  Qualidade:   UserRole.OPERATOR, // ajuste para MANAGER se necessário
};

const DEFAULT_ROLE: UserRole = UserRole.OPERATOR;

// ─── Tipo do usuário de origem ─────────────────────────────────────────────────

interface SourceUser {
  firebase_id: string | null;
  id: string;           // identificador do spot no sistema externo
  name: string;
  email: string;
  sector: string | null;
  role: string;
  schedule: unknown;
  pauses: unknown;
  created_at: string;
  denied_events: unknown;
}

// ─── Lógica principal ──────────────────────────────────────────────────────────

async function syncUsers(): Promise<void> {
  const supabase = createClient(SOURCE_URL!, SOURCE_KEY!);
  const prisma = new PrismaClient();

  try {
    console.log('🔄  Iniciando sincronização de usuários...\n');

    // 1. Busca todos os usuários da tabela de origem (até 1000 registros)
    //    Para bases maiores, use .range(from, to) para paginar.
    const { data: sourceUsers, error } = await supabase
      .from('user')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Falha ao buscar usuários do Supabase: ${error.message}`);
    }

    if (!sourceUsers || sourceUsers.length === 0) {
      console.log('ℹ️  Nenhum usuário encontrado na origem.');
      return;
    }

    console.log(`📋  ${sourceUsers.length} usuário(s) encontrado(s) na origem.\n`);

    const stats = { created: 0, updated: 0, skipped: 0, errors: 0 };
    const errors: { email: string; reason: string }[] = [];

    for (const raw of sourceUsers as SourceUser[]) {
      // Valida campos obrigatórios
      if (!raw.email?.trim()) {
        console.warn(`⚠️  Usuário ignorado (sem e-mail): name="${raw.name}", spot_id="${raw.id}"`);
        stats.skipped++;
        continue;
      }

      const email = raw.email.trim().toLowerCase();
      const name  = raw.name?.trim() || email;
      const role  = ROLE_MAP[raw.role] ?? DEFAULT_ROLE;

      if (!ROLE_MAP[raw.role]) {
        console.warn(`⚠️  Role desconhecido "${raw.role}" para ${email} — usando ${DEFAULT_ROLE}`);
      }

      try {
        const existing = await prisma.user.findUnique({ where: { email } });

        if (existing) {
          // Atualiza dados mutáveis; preserva passwordHash e refreshTokenHash
          await prisma.user.update({
            where:  { email },
            data:   { name, role, department: raw.sector ?? null },
          });
          console.log(`✏️   Atualizado : ${email}  [${role}]`);
          stats.updated++;
        } else {
          // Cria usuário com senha-placeholder (autenticação é via Firebase/SAML)
          const passwordHash = await bcrypt.hash(randomUUID(), 10);

          await prisma.user.create({
            data: {
              email,
              name,
              role,
              department: raw.sector ?? null,
              passwordHash,
              status: 'ACTIVE',
            },
          });
          console.log(`✅  Criado      : ${email}  [${role}]`);
          stats.created++;
        }
      } catch (err: unknown) {
        const reason = err instanceof Error ? err.message : String(err);
        console.error(`❌  Erro em ${email}: ${reason}`);
        errors.push({ email, reason });
        stats.errors++;
      }
    }

    // Relatório final
    console.log('\n─────────────────────────────────────');
    console.log('✅  Sincronização concluída\n');
    console.log(`   Criados  : ${stats.created}`);
    console.log(`   Atualizados: ${stats.updated}`);
    console.log(`   Ignorados: ${stats.skipped}`);
    console.log(`   Erros    : ${stats.errors}`);

    if (errors.length > 0) {
      console.log('\nDetalhes dos erros:');
      errors.forEach(e => console.log(`  • ${e.email}: ${e.reason}`));
    }
  } finally {
    await prisma.$disconnect();
  }
}

// ─── Entry-point ───────────────────────────────────────────────────────────────

syncUsers().catch(err => {
  console.error('\n💥  Falha fatal:', err instanceof Error ? err.message : err);
  process.exit(1);
});
