import { ConflictException, NotFoundException, ValidationPipe } from '@nestjs/common';
import { UpdatePaymentUseCase } from './update-payment.use-case';
import { PaymentsRepository } from '../infra/payments.repository';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { ReceiptsRepository } from '../../receipts/infra/receipts.repository';
import { UpdatePaymentDto } from '../presentation/update-payment.dto';

/**
 * PUT /payments/:id = confirmar pagamento de link legado, e só com comprovante
 * validado. Antes (até 02/10/2026) aceitava nome, URL, valor e status livres, e
 * marcava "pago" sem evidência nenhuma.
 */
const linkPendente = { id: 'pay-001', negotiationId: 'neg-1', amount: '1000.00', status: 'PENDING', deletedAt: null };

describe('UpdatePaymentUseCase — confirmação de pagamento', () => {
  let repo: { findById: jest.Mock; update: jest.Mock };
  let receipts: { countValidatedByNegotiation: jest.Mock };
  let notifications: { notifyManagers: jest.Mock };
  let useCase: UpdatePaymentUseCase;

  beforeEach(() => {
    repo = {
      findById: jest.fn().mockResolvedValue(linkPendente),
      update: jest.fn().mockImplementation((_id, data) => Promise.resolve({ ...linkPendente, ...data })),
    };
    receipts = { countValidatedByNegotiation: jest.fn().mockResolvedValue(1) };
    notifications = { notifyManagers: jest.fn().mockResolvedValue(undefined) };
    useCase = new UpdatePaymentUseCase(
      repo as unknown as PaymentsRepository,
      notifications as unknown as NotificationsService,
      receipts as unknown as ReceiptsRepository,
    );
  });

  it('com comprovante validado: marca pago com a data do SERVIDOR', async () => {
    const antes = Date.now();
    await useCase.execute('pay-001', { status: 'pago', paidAt: '2020-01-01T00:00:00Z' });

    const [, data] = repo.update.mock.calls[0];
    expect(data).toEqual({ status: 'PAID', paidAt: expect.any(Date) });
    expect(data.paidAt.getTime()).toBeGreaterThanOrEqual(antes); // não a data enviada
    expect(notifications.notifyManagers).toHaveBeenCalled();
  });

  it('sem comprovante validado: recusa, sem gravar', async () => {
    receipts.countValidatedByNegotiation.mockResolvedValue(0);
    await expect(useCase.execute('pay-001', { status: 'pago' })).rejects.toThrow(/comprovante/);
    expect(receipts.countValidatedByNegotiation).toHaveBeenCalledWith('neg-1');
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('link expirado com comprovante: pode confirmar (pago por fora)', async () => {
    repo.findById.mockResolvedValue({ ...linkPendente, status: 'EXPIRED' });
    await useCase.execute('pay-001', { status: 'pago' });
    expect(repo.update).toHaveBeenCalled();
  });

  it.each([
    ['PAID', /já está confirmado/],
    ['CANCELLED', /cancelado/],
  ])('link %s: recusa', async (status, msg) => {
    repo.findById.mockResolvedValue({ ...linkPendente, status });
    await expect(useCase.execute('pay-001', { status: 'pago' })).rejects.toThrow(ConflictException);
    await expect(useCase.execute('pay-001', { status: 'pago' })).rejects.toThrow(msg);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('link inexistente ou descartado: 404', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(useCase.execute('x', { status: 'pago' })).rejects.toThrow(NotFoundException);
    repo.findById.mockResolvedValue({ ...linkPendente, deletedAt: new Date() });
    await expect(useCase.execute('pay-001', { status: 'pago' })).rejects.toThrow(NotFoundException);
  });
});

describe('UpdatePaymentDto — o que o PUT aceita', () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const validar = (corpo: unknown) => pipe.transform(corpo, { type: 'body', metatype: UpdatePaymentDto });

  it.each([
    ['URL do link (phishing)', { status: 'pago', link: 'https://golpe.example' }],
    ['valor', { status: 'pago', valor: 1 }],
    ['nome', { status: 'pago', nome: 'x' }],
    ['forma de pagamento', { status: 'pago', paymentMethod: 'pix' }],
    ['validade', { status: 'pago', expiresAt: '2030-01-01' }],
  ])('recusa %s', async (_c, corpo) => {
    await expect(validar(corpo)).rejects.toThrow();
  });

  it.each(['pendente', 'cancelado', 'expirado'])('recusa status "%s"', async (status) => {
    await expect(validar({ status })).rejects.toThrow();
  });

  it('aceita a confirmação, com ou sem paidAt (front antigo)', async () => {
    await expect(validar({ status: 'pago' })).resolves.toBeDefined();
    await expect(validar({ status: 'pago', paidAt: '2026-10-02T12:00:00Z' })).resolves.toBeDefined();
  });
});
