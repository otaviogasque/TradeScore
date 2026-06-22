import {
  PAYMENT_STATUS_TO_PRISMA,
  PAYMENT_STATUS_FROM_PRISMA,
  toPaymentResponse,
} from './payments.entity';

describe('PAYMENT_STATUS_TO_PRISMA', () => {
  it('mapeia todos os status do frontend para o Prisma', () => {
    expect(PAYMENT_STATUS_TO_PRISMA['pendente']).toBe('PENDING');
    expect(PAYMENT_STATUS_TO_PRISMA['pago']).toBe('PAID');
    expect(PAYMENT_STATUS_TO_PRISMA['expirado']).toBe('EXPIRED');
    expect(PAYMENT_STATUS_TO_PRISMA['cancelado']).toBe('CANCELLED');
  });
});

describe('PAYMENT_STATUS_FROM_PRISMA', () => {
  it('mapeia todos os status do Prisma para o frontend', () => {
    expect(PAYMENT_STATUS_FROM_PRISMA['PENDING']).toBe('pendente');
    expect(PAYMENT_STATUS_FROM_PRISMA['PAID']).toBe('pago');
    expect(PAYMENT_STATUS_FROM_PRISMA['EXPIRED']).toBe('expirado');
    expect(PAYMENT_STATUS_FROM_PRISMA['CANCELLED']).toBe('cancelado');
  });

  it('mapeamentos são inversos perfeitos entre si', () => {
    for (const [frontend, prisma] of Object.entries(PAYMENT_STATUS_TO_PRISMA)) {
      expect(PAYMENT_STATUS_FROM_PRISMA[prisma]).toBe(frontend);
    }
  });
});

describe('toPaymentResponse', () => {
  const base = {
    id: 'pay-001',
    negotiationId: 'neg-001',
    nome: 'João Silva',
    link: 'https://pay.example.com/abc',
    amount: '1500.50',
    status: 'PENDING',
    paymentMethod: 'pix',
    createdAt: new Date(),
  };

  it('renomeia amount para valor e converte para number', () => {
    const result = toPaymentResponse(base);
    expect(result.valor).toBe(1500.5);
    expect('amount' in result).toBe(false);
  });

  it('converte status Prisma para frontend', () => {
    const result = toPaymentResponse(base);
    expect(result.status).toBe('pendente');
  });

  it('retorna valor null quando amount é null', () => {
    const result = toPaymentResponse({ ...base, amount: null });
    expect(result.valor).toBeNull();
  });

  it('preserva campos não-mapeados inalterados', () => {
    const result = toPaymentResponse(base);
    expect(result.id).toBe('pay-001');
    expect(result.link).toBe('https://pay.example.com/abc');
  });

  it('status desconhecido passa através sem alteração', () => {
    const result = toPaymentResponse({ ...base, status: 'CUSTOM_STATUS' });
    expect(result.status).toBe('CUSTOM_STATUS');
  });
});
