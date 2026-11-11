import { ChargesRepository } from './charges.repository';

// OBS-003 (10/11/2026): limite de tentativas de cartão pelo link público, no banco.
describe('ChargesRepository — tentativas de cartão pelo link público', () => {
  let prisma: { paymentAttempt: { count: jest.Mock; create: jest.Mock; delete: jest.Mock; update: jest.Mock } };
  let repository: ChargesRepository;
  const opts = { max: 10, windowMs: 3_600_000, inProgressCode: 'PUBLIC_CARD_IN_PROGRESS' };

  beforeEach(() => {
    prisma = {
      paymentAttempt: {
        count: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'att-1' }),
        delete: jest.fn().mockResolvedValue(undefined),
        update: jest.fn().mockResolvedValue(undefined),
      },
    };
    repository = new ChargesRepository(prisma as any, {} as any, {} as any);
  });

  it('grava antes de contar e devolve o id quando cabe na cota', async () => {
    prisma.paymentAttempt.count.mockResolvedValueOnce(3).mockResolvedValueOnce(10);

    await expect(repository.reservePublicCardAttempt('c-1', opts)).resolves.toBe('att-1');
    expect(prisma.paymentAttempt.create).toHaveBeenCalledWith({
      data: { chargeId: 'c-1', attemptNumber: 4, status: 'ERROR', errorCode: 'PUBLIC_CARD_IN_PROGRESS' },
    });
    expect(prisma.paymentAttempt.create.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.paymentAttempt.count.mock.invocationCallOrder[1],
    );
    const [{ where }] = prisma.paymentAttempt.count.mock.calls[1];
    expect(where.chargeId).toBe('c-1');
    expect(Date.now() - where.attemptedAt.gte.getTime()).toBeGreaterThanOrEqual(3_600_000 - 1000);
    expect(prisma.paymentAttempt.delete).not.toHaveBeenCalled();
  });

  it('estourou: apaga a própria linha e devolve null', async () => {
    prisma.paymentAttempt.count.mockResolvedValueOnce(10).mockResolvedValueOnce(11);

    await expect(repository.reservePublicCardAttempt('c-1', opts)).resolves.toBeNull();
    expect(prisma.paymentAttempt.delete).toHaveBeenCalledWith({ where: { id: 'att-1' } });
  });

  it('finishPublicCardAttempt corta a mensagem em 300 caracteres', async () => {
    await repository.finishPublicCardAttempt('att-1', { status: 'ERROR', errorCode: '422', errorMessage: 'x'.repeat(500) });
    const [{ data }] = prisma.paymentAttempt.update.mock.calls[0];
    expect(data.errorMessage).toHaveLength(300);
    expect(data.status).toBe('ERROR');
  });
});
