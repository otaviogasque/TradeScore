import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Admin@123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@tradescore.com' },
    update: {},
    create: {
      name: 'Admin',
      email: 'admin@tradescore.com',
      passwordHash,
      role: 'ADMIN',
    },
  });

  console.log('Seed concluído:', admin.email);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
