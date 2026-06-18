import {
  NEGOTIATION_STATUS_TO_PRISMA,
  NEGOTIATION_STATUS_FROM_PRISMA,
  toNegotiationResponse,
} from './negotiations.entity';

describe('NEGOTIATION_STATUS_TO_PRISMA', () => {
  it('mapeia todos os status do frontend para o Prisma', () => {
    expect(NEGOTIATION_STATUS_TO_PRISMA['pendente']).toBe('PENDING');
    expect(NEGOTIATION_STATUS_TO_PRISMA['em_andamento']).toBe('IN_PROGRESS');
    expect(NEGOTIATION_STATUS_TO_PRISMA['acordado']).toBe('AGREED');
    expect(NEGOTIATION_STATUS_TO_PRISMA['cancelado']).toBe('CANCELLED');
    expect(NEGOTIATION_STATUS_TO_PRISMA['concluido']).toBe('COMPLETED');
  });
});

describe('NEGOTIATION_STATUS_FROM_PRISMA', () => {
  it('mapeia todos os status do Prisma para o frontend', () => {
    expect(NEGOTIATION_STATUS_FROM_PRISMA['PENDING']).toBe('pendente');
    expect(NEGOTIATION_STATUS_FROM_PRISMA['IN_PROGRESS']).toBe('em_andamento');
    expect(NEGOTIATION_STATUS_FROM_PRISMA['AGREED']).toBe('acordado');
    expect(NEGOTIATION_STATUS_FROM_PRISMA['CANCELLED']).toBe('cancelado');
    expect(NEGOTIATION_STATUS_FROM_PRISMA['COMPLETED']).toBe('concluido');
  });

  it('mapeamentos são inversos perfeitos entre si', () => {
    for (const [frontend, prisma] of Object.entries(NEGOTIATION_STATUS_TO_PRISMA)) {
      expect(NEGOTIATION_STATUS_FROM_PRISMA[prisma]).toBe(frontend);
    }
  });
});

describe('toNegotiationResponse', () => {
  const base = {
    id: 'neg-001',
    debtorId: 'dbt-001',
    createdById: 'usr-001',
    status: 'PENDING',
    originalAmount: '5000.00',
    proposedAmount: '3500.00',
    discountAmount: '1500.00',
    discountPercent: '30.00',
    installments: 3,
    amountRecovered: '1166.67',
    remainingBalance: '2333.33',
    notes: 'Acertado com devedor',
    createdBy: { id: 'usr-001', name: 'Carlos Vendedor' },
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  it('converte status Prisma para frontend', () => {
    const result = toNegotiationResponse(base);
    expect(result.status).toBe('pendente');
  });

  it('converte Decimal para number', () => {
    const result = toNegotiationResponse(base);
    expect(result.originalAmount).toBe(5000);
    expect(result.proposedAmount).toBe(3500);
    expect(result.discountAmount).toBe(1500);
    expect(result.discountPercent).toBe(30);
    expect(result.amountRecovered).toBe(1166.67);
    expect(result.remainingBalance).toBe(2333.33);
  });

  it('extrai createdByName do objeto createdBy', () => {
    const result = toNegotiationResponse(base);
    expect(result.createdByName).toBe('Carlos Vendedor');
  });

  it('retorna null para createdByName quando createdBy ausente', () => {
    const { createdBy: _, ...withoutCreatedBy } = base;
    const result = toNegotiationResponse(withoutCreatedBy);
    expect(result.createdByName).toBeNull();
  });

  it('trata Decimals nulos sem erro', () => {
    const minimal = {
      id: 'neg-002',
      status: 'PENDING',
      originalAmount: null,
      proposedAmount: null,
    };
    const result = toNegotiationResponse(minimal);
    expect(result.originalAmount).toBeNull();
    expect(result.proposedAmount).toBeNull();
  });
});
