import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();
// db cast needed until `npx prisma generate` runs with the updated schema
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

async function main() {
  // ── Roles ────────────────────────────────────────────────────────────────
  const adminRole = await db.role.upsert({
    where: { name: 'admin' },
    update: {},
    create: { name: 'admin', description: 'Acesso total ao sistema' },
  });
  const gestorRole = await db.role.upsert({
    where: { name: 'gestor' },
    update: {},
    create: { name: 'gestor', description: 'Gestão de carteiras e relatórios' },
  });
  const operadorRole = await db.role.upsert({
    where: { name: 'operador' },
    update: {},
    create: { name: 'operador', description: 'Operações de negociação' },
  });

  // ── Permissions ──────────────────────────────────────────────────────────
  const permissions = [
    { key: 'debtors:read',         name: 'Visualizar Devedores' },
    { key: 'debtors:write',        name: 'Gerenciar Devedores' },
    { key: 'negotiations:read',    name: 'Visualizar Negociações' },
    { key: 'negotiations:write',   name: 'Gerenciar Negociações' },
    { key: 'payments:read',        name: 'Visualizar Pagamentos' },
    { key: 'payments:write',       name: 'Gerenciar Pagamentos' },
    { key: 'receipts:read',        name: 'Visualizar Comprovantes' },
    { key: 'receipts:write',       name: 'Gerenciar Comprovantes' },
    { key: 'users:read',           name: 'Visualizar Usuários' },
    { key: 'users:write',          name: 'Gerenciar Usuários' },
    { key: 'reports:read',         name: 'Visualizar Relatórios' },
    { key: 'audit:read',           name: 'Visualizar Auditoria' },
    { key: 'settings:write',       name: 'Gerenciar Configurações' },
    { key: 'commissions:read',     name: 'Visualizar Comissões' },
    { key: 'commissions:write',    name: 'Gerenciar Comissões' },
  ];

  const permMap: Record<string, string> = {};
  for (const p of permissions) {
    const perm = await db.permission.upsert({
      where: { key: p.key },
      update: {},
      create: p,
    });
    permMap[p.key] = perm.id;
  }

  // ── RolePermissions ──────────────────────────────────────────────────────
  const adminPerms = Object.keys(permMap);
  const gestorPerms = [
    'debtors:read', 'debtors:write',
    'negotiations:read', 'negotiations:write',
    'payments:read', 'payments:write',
    'receipts:read', 'receipts:write',
    'users:read', 'reports:read',
    'commissions:read',
  ];
  const operadorPerms = [
    'debtors:read',
    'negotiations:read', 'negotiations:write',
    'payments:read',
    'receipts:read', 'receipts:write',
  ];

  const assignPerms = async (roleId: string, keys: string[]) => {
    for (const key of keys) {
      await db.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId: permMap[key] } },
        update: {},
        create: { roleId, permissionId: permMap[key] },
      });
    }
  };

  await assignPerms(adminRole.id, adminPerms);
  await assignPerms(gestorRole.id, gestorPerms);
  await assignPerms(operadorRole.id, operadorPerms);

  // ── Users ────────────────────────────────────────────────────────────────
  const demoUsers = [
    { name: 'Admin',    email: 'adm@tradestars.com.br', password: 'admin123',    role: 'ADMIN' as const,    roleObj: adminRole },
    { name: 'Filipe',   email: 'filipe@gairup.app',     password: 'gestor123',   role: 'MANAGER' as const,  roleObj: gestorRole },
    { name: 'Geniluka', email: 'geniluka@gmail.com',    password: 'operador123', role: 'OPERATOR' as const, roleObj: operadorRole },
  ];

  for (const u of demoUsers) {
    const hash = await bcrypt.hash(u.password, 10);
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { passwordHash: hash },
      create: { name: u.name, email: u.email, passwordHash: hash, role: u.role },
    });
    await db.userRoleAssignment.upsert({
      where: { userId_roleId: { userId: user.id, roleId: u.roleObj.id } },
      update: {},
      create: { userId: user.id, roleId: u.roleObj.id },
    });
  }

  const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'adm@tradestars.com.br' } });

  // ── Payment Methods ──────────────────────────────────────────────────────
  const paymentMethods = [
    // PIX
    { name: 'PIX',                                          type: 'manual',     method: 'pix',                    isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'PIX Itaú',                                     type: 'manual',     method: 'pix',                    isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'PIX Santander',                                type: 'manual',     method: 'pix',                    isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'PIX GetNet Maquineta',                         type: 'manual',     method: 'pix',                    isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'PIX Rede Maquineta',                           type: 'manual',     method: 'pix',                    isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'PIX Parcelado',                                type: 'manual',     method: 'pix',                    isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    // Boleto
    { name: 'Boleto',                                       type: 'manual',     method: 'boleto',                 isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Boleto Entrada a Pagar',                       type: 'manual',     method: 'boleto',                 isInstantPayment: false, maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Boleto Parcelado',                             type: 'manual',     method: 'boleto',                 isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Boleto Parcelado 1x',                          type: 'manual',     method: 'boleto',                 isInstantPayment: false, maxInstallments: 1,  minInstallmentValue: 50 },
    // Transferência
    { name: 'Transferência Bancária',                       type: 'manual',     method: 'transferencia_bancaria', isInstantPayment: false, maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Remessa Online à Vista',                       type: 'manual',     method: 'transferencia_bancaria', isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Remessa Online Parcelado',                     type: 'manual',     method: 'transferencia_bancaria', isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    // Cartão de Crédito
    { name: 'Cartão de Crédito',                            type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'CC Recorrente',                                type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Asaas',                                        type: 'automatico', method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Cartão de Crédito - Asaas',                    type: 'automatico', method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Cartão de Crédito - Asaas - Manual',           type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Cartão de Crédito - Asaas - à Vista - Manual', type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Cartão de Crédito à Vista - Asaas',            type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Cartão de Crédito - Cielo',                    type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Cartão de Crédito - Cielo - Manual',           type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Cartão de Crédito - Cielo - à Vista - Manual', type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Cartão de Crédito à Vista - Cielo',            type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Cartão de Crédito - Cielo Recorrente - Manual',type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Cartão de Crédito - GetNet - Manual',          type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Cartão de Crédito - À Vista - GetNet - Manual',type: 'manual',     method: 'cartao_credito',         isInstantPayment: false, maxInstallments: 1,  minInstallmentValue: 1  },
    // Cartão de Débito
    { name: 'Cartão de Débito - GetNet - Manual',           type: 'manual',     method: 'cartao_debito',          isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    // PayPal
    { name: 'PayPal',                                       type: 'manual',     method: 'outro',                  isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Paypal à Vista',                               type: 'manual',     method: 'outro',                  isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Paypal Parcelado',                             type: 'manual',     method: 'outro',                  isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Paypal Parcelado - Manual',                    type: 'manual',     method: 'outro',                  isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    // Internacional / Outros
    { name: 'Bic Angola à Vista',                           type: 'manual',     method: 'outro',                  isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Bic Angola Parcelado',                         type: 'manual',     method: 'outro',                  isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Principia',                                    type: 'manual',     method: 'outro',                  isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 50 },
    { name: 'Principia à Vista',                            type: 'manual',     method: 'outro',                  isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Japão',                                        type: 'manual',     method: 'outro',                  isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 1  },
    { name: 'Criptomoeda à Vista',                          type: 'manual',     method: 'outro',                  isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Dinheiro',                                     type: 'manual',     method: 'outro',                  isInstantPayment: true,  maxInstallments: 1,  minInstallmentValue: 1  },
    { name: 'Meios Alternativos',                           type: 'manual',     method: 'outro',                  isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 1  },
    { name: 'Outros',                                       type: 'manual',     method: 'outro',                  isInstantPayment: false, maxInstallments: 12, minInstallmentValue: 1  },
  ].map(pm => ({ ...pm, enabled: true }));

  for (const pm of paymentMethods) {
    const existing = await prisma.paymentMethod.findFirst({ where: { name: pm.name } });
    if (!existing) await prisma.paymentMethod.create({ data: pm });
  }

  // ── Default Settings ─────────────────────────────────────────────────────
  const settings = [
    { key: 'default_commission_rate', value: '5' },
    { key: 'payment_link_expiration_days', value: '7' },
  ];

  for (const s of settings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }

  console.log('Seed concluído:', {
    admin: admin.email,
    roles: [adminRole.name, gestorRole.name, operadorRole.name],
    permissions: permissions.length,
    paymentMethods: paymentMethods.length,
    settings: settings.length,
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
