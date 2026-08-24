import { UnauthorizedException } from '@nestjs/common';
import { HandleAsaasWebhookUseCase } from './handle-asaas-webhook.use-case';
import { ChargesRepository } from '../infra/charges.repository';

describe('HandleAsaasWebhookUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let useCase: HandleAsaasWebhookUseCase;

  beforeEach(() => {
    process.env.ASAAS_WEBHOOK_TOKEN_SANDBOX = 'super-secret-token';
    chargesRepository = {
      findByExternalChargeId: jest.fn(),
      applyStatusFromGateway: jest.fn(),
    };
    useCase = new HandleAsaasWebhookUseCase(chargesRepository as ChargesRepository);
  });

  afterEach(() => {
    delete process.env.ASAAS_WEBHOOK_TOKEN_SANDBOX;
  });

  it('lança erro se ASAAS_WEBHOOK_TOKEN_SANDBOX não estiver configurado', async () => {
    delete process.env.ASAAS_WEBHOOK_TOKEN_SANDBOX;

    await expect(
      useCase.execute('qualquer-token', { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', status: 'RECEIVED' } }),
    ).rejects.toThrow('ASAAS_WEBHOOK_TOKEN_SANDBOX');
  });

  it('rejeita quando o token do header não confere', async () => {
    await expect(
      useCase.execute('token-errado', { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', status: 'RECEIVED' } }),
    ).rejects.toThrow(UnauthorizedException);
    expect(chargesRepository.findByExternalChargeId).not.toHaveBeenCalled();
  });

  it('rejeita quando não há token no header', async () => {
    await expect(
      useCase.execute(undefined, { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', status: 'RECEIVED' } }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('ignora eventos sem payment.id/status', async () => {
    const result = await useCase.execute('super-secret-token', { event: 'SOME_OTHER_EVENT' });

    expect(result).toEqual({ handled: false });
    expect(chargesRepository.findByExternalChargeId).not.toHaveBeenCalled();
  });

  it('não faz nada se não achar nenhuma Charge com esse externalChargeId', async () => {
    (chargesRepository.findByExternalChargeId as jest.Mock).mockResolvedValue(null);

    const result = await useCase.execute('super-secret-token', {
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_1', status: 'RECEIVED' },
    });

    expect(result).toEqual({ handled: false });
    expect(chargesRepository.applyStatusFromGateway).not.toHaveBeenCalled();
  });

  it('resolve a Charge correspondente com o status mapeado', async () => {
    (chargesRepository.findByExternalChargeId as jest.Mock).mockResolvedValue({ id: 'charge-1' });
    const event = { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', status: 'RECEIVED' } };

    const result = await useCase.execute('super-secret-token', event);

    expect(chargesRepository.findByExternalChargeId).toHaveBeenCalledWith('pay_1');
    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith('charge-1', 'CONFIRMED', event);
    expect(result).toEqual({ handled: true, chargeId: 'charge-1' });
  });

  it('mapeia PAYMENT_OVERDUE para EXPIRED', async () => {
    (chargesRepository.findByExternalChargeId as jest.Mock).mockResolvedValue({ id: 'charge-1' });

    await useCase.execute('super-secret-token', { event: 'PAYMENT_OVERDUE', payment: { id: 'pay_1', status: 'OVERDUE' } });

    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith('charge-1', 'EXPIRED', expect.anything());
  });
});
