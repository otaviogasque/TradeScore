import { ConflictException, NotFoundException } from '@nestjs/common';
import { RefreshChargeStatusUseCase } from './refresh-charge-status.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';
import { PaypalOrdersAdapter } from '../infra/paypal-orders.adapter';
import { PaypalSubscriptionsAdapter } from '../infra/paypal-subscriptions.adapter';
import { AsaasPermanentError } from '../../../infra/asaas/asaas-errors';

describe('RefreshChargeStatusUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let gateway: Partial<PaymentGatewayAdapter>;
  let paypalOrders: Partial<PaypalOrdersAdapter>;
  let paypalSubscriptions: Partial<PaypalSubscriptionsAdapter>;
  let useCase: RefreshChargeStatusUseCase;

  beforeEach(() => {
    chargesRepository = {
      findById: jest.fn(),
      applyStatusFromGateway: jest.fn().mockResolvedValue({ id: 'charge-1', status: 'CONFIRMED' }),
    };
    gateway = {
      consultCharge: jest.fn().mockResolvedValue({ status: 'CONFIRMED', raw: { id: 'pay_1' } }),
    };
    paypalOrders = {
      getOrder: jest.fn().mockResolvedValue({ status: 'CONFIRMED', raw: { id: 'order-1' } }),
    };
    paypalSubscriptions = {
      getSubscription: jest.fn().mockResolvedValue({ status: 'CONFIRMED', raw: { id: 'sub-1' } }),
    };
    useCase = new RefreshChargeStatusUseCase(
      chargesRepository as ChargesRepository,
      gateway as PaymentGatewayAdapter,
      paypalOrders as PaypalOrdersAdapter,
      paypalSubscriptions as PaypalSubscriptionsAdapter,
    );
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1')).rejects.toThrow(NotFoundException);
    expect(gateway.consultCharge).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando a cobrança não tem externalChargeId', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', gateway: 'ASAAS', externalChargeId: null });

    await expect(useCase.execute('charge-1')).rejects.toThrow(ConflictException);
    expect(gateway.consultCharge).not.toHaveBeenCalled();
  });

  it('consulta a Asaas e aplica o status retornado', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', gateway: 'ASAAS', externalChargeId: 'pay_1' });

    const result = await useCase.execute('charge-1');

    expect(gateway.consultCharge).toHaveBeenCalledWith('pay_1');
    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith(
      'charge-1',
      'CONFIRMED',
      { id: 'pay_1' },
    );
    expect(result).toEqual({ id: 'charge-1', status: 'CONFIRMED' });
  });

  it('converte erro definitivo da Asaas em exceção HTTP', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', gateway: 'ASAAS', externalChargeId: 'pay_1' });
    (gateway.consultCharge as jest.Mock).mockRejectedValue(new AsaasPermanentError(400, {}));

    await expect(useCase.execute('charge-1')).rejects.toThrow();
    expect(chargesRepository.applyStatusFromGateway).not.toHaveBeenCalled();
  });

  it('consulta a order no PayPal quando a charge não tem totalCycles (à vista)', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      gateway: 'PAYPAL',
      externalChargeId: 'order-1',
      metadata: null,
    });

    await useCase.execute('charge-1');

    expect(paypalOrders.getOrder).toHaveBeenCalledWith('order-1');
    expect(paypalSubscriptions.getSubscription).not.toHaveBeenCalled();
  });

  it('consulta a assinatura no PayPal quando a charge tem totalCycles (parcelado)', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      gateway: 'PAYPAL',
      externalChargeId: 'sub-1',
      metadata: { cycleIndex: 2, totalCycles: 6 },
    });

    await useCase.execute('charge-1');

    expect(paypalSubscriptions.getSubscription).toHaveBeenCalledWith('sub-1');
    expect(paypalOrders.getOrder).not.toHaveBeenCalled();
  });

  it('lança ConflictException para gateways sem consulta suportada (ex.: Cielo)', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      gateway: 'CIELO',
      externalChargeId: 'pay_cielo_1',
    });

    await expect(useCase.execute('charge-1')).rejects.toThrow(ConflictException);
    expect(chargesRepository.applyStatusFromGateway).not.toHaveBeenCalled();
  });
});
