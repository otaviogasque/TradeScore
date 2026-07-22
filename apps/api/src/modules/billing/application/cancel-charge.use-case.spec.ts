import { ConflictException, NotFoundException } from '@nestjs/common';
import { CancelChargeUseCase } from './cancel-charge.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';
import { CieloAdapter } from '../infra/cielo.adapter';
import { PaypalSubscriptionsAdapter } from '../infra/paypal-subscriptions.adapter';

describe('CancelChargeUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let gateway: Partial<PaymentGatewayAdapter>;
  let cielo: Partial<CieloAdapter>;
  let paypalSubscriptions: Partial<PaypalSubscriptionsAdapter>;
  let useCase: CancelChargeUseCase;

  beforeEach(() => {
    chargesRepository = {
      findById: jest.fn(),
      cancel: jest.fn().mockResolvedValue({ id: 'charge-1', status: 'CANCELLED' }),
      cancelPendingByPlanId: jest.fn().mockResolvedValue(undefined),
    };
    gateway = { cancelCharge: jest.fn().mockResolvedValue(undefined) };
    cielo = { cancelCharge: jest.fn().mockResolvedValue(undefined) };
    paypalSubscriptions = { cancelSubscription: jest.fn().mockResolvedValue(undefined) };
    useCase = new CancelChargeUseCase(
      chargesRepository as ChargesRepository,
      gateway as PaymentGatewayAdapter,
      cielo as CieloAdapter,
      paypalSubscriptions as PaypalSubscriptionsAdapter,
    );
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1')).rejects.toThrow(NotFoundException);
    expect(chargesRepository.cancel).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando a cobrança já está CONFIRMED', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', status: 'CONFIRMED' });

    await expect(useCase.execute('charge-1')).rejects.toThrow(ConflictException);
    expect(chargesRepository.cancel).not.toHaveBeenCalled();
  });

  it('cancela a cobrança quando ela está PENDING e não é do gateway Asaas', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', status: 'PENDING', gateway: 'MANUAL' });

    const result = await useCase.execute('charge-1');

    expect(gateway.cancelCharge).not.toHaveBeenCalled();
    expect(chargesRepository.cancel).toHaveBeenCalledWith('charge-1');
    expect(result).toEqual({ id: 'charge-1', status: 'CANCELLED' });
  });

  it('cancela na Asaas antes de cancelar localmente quando gateway=ASAAS e há externalChargeId', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'ASAAS',
      externalChargeId: 'pay_1',
    });

    await useCase.execute('charge-1');

    expect(gateway.cancelCharge).toHaveBeenCalledWith('pay_1');
    expect(chargesRepository.cancel).toHaveBeenCalledWith('charge-1');
  });

  it('não cancela localmente se a Asaas rejeitar o cancelamento', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'ASAAS',
      externalChargeId: 'pay_1',
    });
    (gateway.cancelCharge as jest.Mock).mockRejectedValue(new Error('falhou'));

    await expect(useCase.execute('charge-1')).rejects.toThrow();
    expect(chargesRepository.cancel).not.toHaveBeenCalled();
  });

  it('cancela na Cielo antes de cancelar localmente quando gateway=CIELO e há externalChargeId', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'CIELO',
      externalChargeId: 'pay_cielo_1',
    });

    await useCase.execute('charge-1');

    expect(cielo.cancelCharge).toHaveBeenCalledWith('pay_cielo_1');
    expect(gateway.cancelCharge).not.toHaveBeenCalled();
    expect(chargesRepository.cancel).toHaveBeenCalledWith('charge-1');
  });

  it('não cancela localmente se a Cielo rejeitar o cancelamento', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'CIELO',
      externalChargeId: 'pay_cielo_1',
    });
    (cielo.cancelCharge as jest.Mock).mockRejectedValue(new Error('falhou'));

    await expect(useCase.execute('charge-1')).rejects.toThrow();
    expect(chargesRepository.cancel).not.toHaveBeenCalled();
  });

  it('não cancela ciclos futuros pra uma cobrança Cielo comum (parcelado, sem totalCycles)', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'CIELO',
      externalChargeId: 'pay_cielo_1',
      metadata: { installments: 6 },
      negotiationChargePlanId: 'plan-1',
    });

    await useCase.execute('charge-1');

    expect(chargesRepository.cancelPendingByPlanId).not.toHaveBeenCalled();
  });

  it('cancela também os ciclos futuros do mesmo plano quando a cobrança Cielo é recorrente (totalCycles definido)', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'CIELO',
      externalChargeId: 'pay_cielo_1',
      metadata: { cycleIndex: 2, totalCycles: 3 },
      negotiationChargePlanId: 'plan-1',
    });

    await useCase.execute('charge-1');

    expect(chargesRepository.cancelPendingByPlanId).toHaveBeenCalledWith('plan-1', 'charge-1');
    expect(chargesRepository.cancel).toHaveBeenCalledWith('charge-1');
  });

  it('cancela os ciclos futuros mesmo quando o ciclo atual ainda não foi cobrado (sem externalChargeId)', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-2',
      status: 'PENDING',
      gateway: 'CIELO',
      externalChargeId: null,
      metadata: { cycleIndex: 2, totalCycles: 3, cardToken: 'token-abc' },
      negotiationChargePlanId: 'plan-1',
    });

    await useCase.execute('charge-2');

    expect(cielo.cancelCharge).not.toHaveBeenCalled();
    expect(chargesRepository.cancelPendingByPlanId).toHaveBeenCalledWith('plan-1', 'charge-2');
  });

  it('cancela a assinatura no PayPal antes de cancelar localmente quando a charge tem totalCycles (Subscriptions)', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'PAYPAL',
      externalChargeId: 'sub-1',
      metadata: { cycleIndex: 2, totalCycles: 6 },
    });

    await useCase.execute('charge-1');

    expect(paypalSubscriptions.cancelSubscription).toHaveBeenCalledWith('sub-1');
    expect(chargesRepository.cancel).toHaveBeenCalledWith('charge-1');
  });

  it('não chama o PayPal para cancelar uma Order (à vista, sem totalCycles) — só cancela localmente', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'PAYPAL',
      externalChargeId: 'order-1',
      metadata: null,
    });

    await useCase.execute('charge-1');

    expect(paypalSubscriptions.cancelSubscription).not.toHaveBeenCalled();
    expect(chargesRepository.cancel).toHaveBeenCalledWith('charge-1');
  });

  it('não cancela localmente se o PayPal rejeitar o cancelamento da assinatura', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'PAYPAL',
      externalChargeId: 'sub-1',
      metadata: { totalCycles: 6 },
    });
    (paypalSubscriptions.cancelSubscription as jest.Mock).mockRejectedValue(new Error('falhou'));

    await expect(useCase.execute('charge-1')).rejects.toThrow();
    expect(chargesRepository.cancel).not.toHaveBeenCalled();
  });
});
