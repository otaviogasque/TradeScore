import {
  RECEIPT_STATUS_TO_PRISMA,
  RECEIPT_STATUS_FROM_PRISMA,
  toReceiptResponse,
} from './receipts.entity';

describe('RECEIPT_STATUS_TO_PRISMA', () => {
  it('mapeia todos os status do frontend para o Prisma', () => {
    expect(RECEIPT_STATUS_TO_PRISMA['pendente']).toBe('PENDING');
    expect(RECEIPT_STATUS_TO_PRISMA['validado']).toBe('VALIDATED');
    expect(RECEIPT_STATUS_TO_PRISMA['rejeitado']).toBe('REJECTED');
  });
});

describe('RECEIPT_STATUS_FROM_PRISMA', () => {
  it('mapeia todos os status do Prisma para o frontend', () => {
    expect(RECEIPT_STATUS_FROM_PRISMA['PENDING']).toBe('pendente');
    expect(RECEIPT_STATUS_FROM_PRISMA['VALIDATED']).toBe('validado');
    expect(RECEIPT_STATUS_FROM_PRISMA['REJECTED']).toBe('rejeitado');
  });

  it('mapeamentos são inversos perfeitos entre si', () => {
    for (const [frontend, prisma] of Object.entries(RECEIPT_STATUS_TO_PRISMA)) {
      expect(RECEIPT_STATUS_FROM_PRISMA[prisma]).toBe(frontend);
    }
  });
});

describe('toReceiptResponse', () => {
  it('converte status Prisma para frontend', () => {
    const result = toReceiptResponse({ id: 'rec-001', status: 'VALIDATED' });
    expect(result.status).toBe('validado');
  });

  it('preserva campos não-mapeados inalterados', () => {
    const result = toReceiptResponse({ id: 'rec-001', url: 'https://s3.example.com/file.pdf', status: 'PENDING' });
    expect(result.id).toBe('rec-001');
    expect(result.url).toBe('https://s3.example.com/file.pdf');
  });

  it('status desconhecido passa através sem alteração', () => {
    const result = toReceiptResponse({ status: 'CUSTOM' });
    expect(result.status).toBe('CUSTOM');
  });
});
