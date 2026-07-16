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
import { resolveRole, resolveStatus } from './resolve-role';

// ─── Configuração ─────────────────────────────────────────────────────────────

const SOURCE_URL = process.env.SOURCE_SUPABASE_URL;
const SOURCE_KEY = process.env.SOURCE_SUPABASE_KEY;

if (!SOURCE_URL || !SOURCE_KEY) {
  console.error(
    'ERRO: defina SOURCE_SUPABASE_URL e SOURCE_SUPABASE_KEY no .env antes de executar.'
  );
  process.exit(1);
}

// ─── Tipo do usuário de origem ─────────────────────────────────────────────────

interface SourceUser {
  firebase_id: string | null;
  id: string;
  name: string;
  email: string;
  sector: string | null;
  role: string;
  schedule: unknown;
  pauses: unknown;
  created_at: string;
  denied_events: unknown;
}

interface UserRecord {
  email: string;
  name: string;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE';
  department: string | null;
  isNew: boolean;
  passwordHash?: string;
}

// ─── Lógica principal ──────────────────────────────────────────────────────────

async function syncUsers(): Promise<void> {
  const supabase = createClient(SOURCE_URL!, SOURCE_KEY!);
  const prisma = new PrismaClient();

  try {
    console.log('🔄  Iniciando sincronização de usuários...\n');

    // 1. Busca todos os usuários da origem
    const { data: sourceUsers, error } = await supabase
      .from('user')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) throw new Error(`Falha ao buscar usuários do Supabase: ${error.message}`);
    if (!sourceUsers?.length) {
      console.log('ℹ️  Nenhum usuário encontrado na origem.');
      return;
    }

    // 2. Filtra registros válidos
    const valid: SourceUser[] = [];
    let skipped = 0;
    for (const raw of sourceUsers as SourceUser[]) {
      if (!raw.email?.trim()) {
        console.warn(`⚠️  Ignorado (sem e-mail): name="${raw.name}", spot_id="${raw.id}"`);
        skipped++;
      } else {
        valid.push(raw);
      }
    }

    console.log(`📋  ${sourceUsers.length} encontrado(s) na origem — ${valid.length} válido(s), ${skipped} ignorado(s).\n`);

    // 3. Uma query para saber quais emails já existem no TradeScore
    const validEmails = valid.map(u => u.email.trim().toLowerCase());
    const existing = await prisma.user.findMany({
      where: { email: { in: validEmails } },
      select: { email: true },
    });
    const existingSet = new Set(existing.map(u => u.email));

    // 4. Monta registros e gera hashes para os novos em paralelo
    const records: UserRecord[] = valid.map(raw => {
      const email = raw.email.trim().toLowerCase();
      return {
        email,
        name: raw.name?.trim() || email,
        role: resolveRole(email, raw.sector, raw.role),
        status: resolveStatus(email),
        department: raw.sector ?? null,
        isNew: !existingSet.has(email),
      };
    });

    // Gera hashes apenas para os novos; existentes recebem placeholder (create nunca executa para eles)
    const placeholderHash = await bcrypt.hash(randomUUID(), 10);
    await Promise.all(
      records
        .filter(r => r.isNew)
        .map(async r => {
          r.passwordHash = await bcrypt.hash(randomUUID(), 10);
        }),
    );
    records.filter(r => !r.isNew).forEach(r => { r.passwordHash = placeholderHash; });

    // 5. Uma transação com todos os upserts
    await prisma.$transaction(
      records.map(r =>
        prisma.user.upsert({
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

    // 6. Relatório
    const created = records.filter(r => r.isNew).length;
    const updated = records.filter(r => !r.isNew).length;

    records.forEach(r =>
      console.log(
        r.isNew
          ? `✅  Criado      : ${r.email}  [${r.role}]`
          : `✏️   Atualizado : ${r.email}  [${r.role}]`,
      ),
    );

    console.log('\n─────────────────────────────────────');
    console.log('✅  Sincronização concluída\n');
    console.log(`   Criados    : ${created}`);
    console.log(`   Atualizados: ${updated}`);
    console.log(`   Ignorados  : ${skipped}`);
    console.log(`   Queries DB : 3 (emails existentes + hashes paralelos + 1 transação)`);
  } finally {
    await prisma.$disconnect();
  }
}

// ─── Entry-point ───────────────────────────────────────────────────────────────

syncUsers().catch(err => {
  console.error('\n💥  Falha fatal:', err instanceof Error ? err.message : err);
  process.exit(1);
});
