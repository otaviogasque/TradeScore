import {
  DEBTOR_STATUS_TO_PRISMA,
  DEBTOR_STATUS_FROM_PRISMA,
  toDebtorResponse,
} from './debtors.entity';

describe('DEBTOR_STATUS_TO_PRISMA', () => {
  it('mapeia todos os status do frontend para o Prisma', () => {
    expect(DEBTOR_STATUS_TO_PRISMA['ativo']).toBe('ACTIVE');
    expect(DEBTOR_STATUS_TO_PRISMA['em_negociacao']).toBe('IN_NEGOTIATION');
    expect(DEBTOR_STATUS_TO_PRISMA['acordado']).toBe('AGREED');
    expect(DEBTOR_STATUS_TO_PRISMA['quitado']).toBe('PAID_OFF');
    expect(DEBTOR_STATUS_TO_PRISMA['inativo']).toBe('INACTIVE');
  });
});

describe('DEBTOR_STATUS_FROM_PRISMA', () => {
  it('mapeia todos os status do Prisma para o frontend', () => {
    expect(DEBTOR_STATUS_FROM_PRISMA['ACTIVE']).toBe('ativo');
    expect(DEBTOR_STATUS_FROM_PRISMA['IN_NEGOTIATION']).toBe('em_negociacao');
    expect(DEBTOR_STATUS_FROM_PRISMA['AGREED']).toBe('acordado');
    expect(DEBTOR_STATUS_FROM_PRISMA['PAID_OFF']).toBe('quitado');
    expect(DEBTOR_STATUS_FROM_PRISMA['INACTIVE']).toBe('inativo');
  });

  it('mapeamentos sÃ£o inversos perfeitos entre si', () => {
    for (const [frontend, prisma] of Object.entries(DEBTOR_STATUS_TO_PRISMA)) {
      expect(DEBTOR_STATUS_FROM_PRISMA[prisma]).toBe(frontend);
    }
  });
});

describe('toDebtorResponse', () => {
  const base = {
    id: 'abc-123',
    name: 'JoÃ£o Silva',
    cpfCnpj: '123.456.789-00',
    status: 'ACTIVE',
    totalDebt: '1500.50',
    debtDate: new Date('2025-01-15'),
    originalPurchaseAmount: '3000.00',
    purchaseDate: new Date('2024-06-01'),
    installmentAmount: '500.00',
    defaultStartDate: new Date('2025-03-01'),
    accruedInterest: '150.25',
    penalties: '75.00',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  it('converte status Prisma para frontend', () => {
    const result = toDebtorResponse(base);
    expect(result.status).toBe('ativo');
  });

  it('converte Decimal para number', () => {
    const result = toDebtorResponse(base);
    expect(result.totalDebt).toBe(1500.5);
    expect(result.originalPurchaseAmount).toBe(3000);
    expect(result.installmentAmount).toBe(500);
    expect(result.accruedInterest).toBe(150.25);
    expect(result.penalties).toBe(75);
  });

  it('converte datas para string ISO (YYYY-MM-DD)', () => {
    const result = toDebtorResponse(base);
    expect(result.debtDate).toBe('2025-01-15');
    expect(result.purchaseDate).toBe('2024-06-01');
    expect(result.defaultStartDate).toBe('2025-03-01');
  });

  it('trata campos nulos/undefined sem erro', () => {
    const minimal = { id: 'x', name: 'Test', status: 'ACTIVE' };
    const result = toDebtorResponse(minimal);
    expect(result.totalDebt).toBeNull();
    expect(result.debtDate).toBeNull();
    expect(result.originalPurchaseAmount).toBeNull();
  });

  it('preserva campos nÃ£o-mapeados inalterados', () => {
    const result = toDebtorResponse(base);
    expect(result.id).toBe('abc-123');
    expect(result.name).toBe('JoÃ£o Silva');
    expect(result.cpfCnpj).toBe('123.456.789-00');
  });
});
