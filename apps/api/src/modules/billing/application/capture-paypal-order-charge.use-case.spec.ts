import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { CapturePaypalOrderChargeUseCase } from './capture-paypal-order-charge.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { PaypalOrdersAdapter } from '../infra/paypal-orders.adapter';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';

describe('CapturePaypalOrderChargeUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let paypalOrders: Partial<PaypalOrdersAdapter>;
  let useCase: CapturePaypalOrderChargeUseCase;

  const pendingCharge = {
    id: 'charge-1',
    method: 'CREDIT_CARD',
    gateway: 'PAYPAL',
    status: 'PENDING',
    amount: 500,
    externalChargeId: 'order-1',
  };

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = 'a'.repeat(64);
    chargesRepository = {
      findById: jest.fn().mockResolvedValue(pendingCharge),
      applyStatusFromGateway: jest.fn().mockResolvedValue({
        id: 'charge-1',
        method: 'CREDIT_CARD',
        status: 'CONFIRMED',
        amount: 500,
      }),
    };
    paypalOrders = {
      captureOrder: jest.fn().mockResolvedValue({ status: 'CONFIRMED', raw: { id: 'order-1', status: 'COMPLETED' } }),
    };
    useCase = new CapturePaypalOrderChargeUseCase(
      chargesRepository as ChargesRepository,
      paypalOrders as PaypalOrdersAdapter,
    );
  });

  it('rejeita quando o token é inválido', async () => {
    await expect(useCase.execute('charge-1', 'token-invalido')).rejects.toThrow(UnauthorizedException);
    expect(chargesRepository.findById).not.toHaveBeenCalled();
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1', token)).rejects.toThrow(NotFoundException);
  });

  it('lança ConflictException quando a cobrança não é PayPal/cartão capturável', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ ...pendingCharge, status: 'CONFIRMED' });

    await expect(useCase.execute('charge-1', token)).rejects.toThrow(ConflictException);
    expect(paypalOrders.captureOrder).not.toHaveBeenCalled();
  });

  it('captura a order no PayPal e aplica o status resultante na Charge', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');

    const result = await useCase.execute('charge-1', token);

    expect(paypalOrders.captureOrder).toHaveBeenCalledWith('order-1');
    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith(
      'charge-1',
      'CONFIRMED',
      { id: 'order-1', status: 'COMPLETED' },
    );
    expect(result).toEqual({ id: 'charge-1', method: 'CREDIT_CARD', status: 'CONFIRMED', amount: 500 });
  });
});
