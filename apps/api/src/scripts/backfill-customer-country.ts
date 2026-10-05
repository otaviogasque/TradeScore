/**
 * Preenche o país dos alunos sem país a partir do DDI do telefone (ver
 * country-from-phone.ts). Nunca sobrescreve um país já preenchido.
 *
 * Como executar (em apps/api):
 *   npm run customers:backfill-country              -> só mostra o que faria
 *   npm run customers:backfill-country -- --execute -> grava
 */

import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';
import { countryFromPhone } from '../modules/customers/domain/country-from-phone';

async function main(): Promise<void> {
  const execute = process.argv.includes('--execute');
  const prisma = new PrismaClient();
  try {
    const customers = await prisma.customer.findMany({
      where: { deletedAt: null, OR: [{ country: null }, { country: '' }], NOT: { phone: null } },
      select: { id: true, phone: true },
    });

    const porPais = new Map<string, string[]>();
    let semPais = 0;
    for (const c of customers) {
      const country = countryFromPhone(c.phone);
      if (!country) { semPais++; continue; }
      porPais.set(country, [...(porPais.get(country) ?? []), c.id]);
    }

    console.log(`Alunos sem país e com telefone: ${customers.length}`);
    console.log(`País identificado: ${customers.length - semPais} · sem como identificar: ${semPais}\n`);
    for (const [country, ids] of [...porPais].sort((a, b) => b[1].length - a[1].length)) {
      console.log(`  ${country.padEnd(24)} ${ids.length}`);
    }

    if (!execute) {
      console.log('\nSimulação — nada gravado. Para gravar: npm run customers:backfill-country -- --execute');
      return;
    }

    let gravados = 0;
    for (const [country, ids] of porPais) {
      // Repete a condição de "sem país" no update: se alguém preencheu à mão
      // enquanto o script rodava, o valor dela fica.
      const { count } = await prisma.customer.updateMany({
        where: { id: { in: ids }, OR: [{ country: null }, { country: '' }] },
        data: { country },
      });
      gravados += count;
    }
    console.log(`\n✅  País gravado em ${gravados} alunos.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
