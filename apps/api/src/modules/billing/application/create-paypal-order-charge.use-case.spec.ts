import { NotFoundException } from '@nestjs/common';
import { CreatePaypalOrderChargeUseCase } from './create-paypal-order-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { PaypalOrdersAdapter } from '../infra/paypal-orders.adapter';

describe('CreatePaypalOrderChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let paypalOrders: Partial<PaypalOrdersAdapter>;
  let useCase: CreatePaypalOrderChargeUseCase;

  const negotiation = {
    id: 'neg-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Fulano', cpfCnpj: '123', email: 'a@b.com', phone: '119' },
  };
  const dto = { negotiationId: 'neg-1', amount: 100, dueDate: '2026-08-01' };

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = 'a'.repeat(64);
    process.env.CHECKOUT_PUBLIC_URL_SANDBOX = 'https://payment.tradestars.com.br';

    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    chargesRepository = {
      findActiveByIdempotencyKey: jest.fn().mockResolvedValue(null),
      applyStatusFromGateway: jest.fn(),
      setCheckoutInfo: jest.fn().mockResolvedValue({ id: 'charge-1', checkoutUrl: 'https://paypal.com/approve/order-1' }),
    };
    paymentsRepository = {
      createWithCharge: jest.fn().mockResolvedValue({
        payment: { id: 'payment-1' },
        charge: { id: 'charge-1', status: 'PENDING' },
      }),
    };
    paypalOrders = {
      createOrder: jest.fn().mockResolvedValue({
        externalChargeId: 'order-1',
        checkoutUrl: 'https://paypal.com/approve/order-1',
        raw: {},
      }),
    };
    useCase = new CreatePaypalOrderChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
      paypalOrders as PaypalOrdersAdapter,
    );
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute(dto)).rejects.toThrow(NotFoundException);
  });

  // Cada rota de gateway é chamável direto, sem passar pelo CreateChargeUseCase —
  // as duas travas precisam existir em todas, senão a API contorna o que a tela
  // respeita.
  it('recusa emitir cobrança para cliente na blacklist, sem persistir nada', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      customer: { ...(negotiation as any).customer, name: 'Fulano', blacklistedAt: new Date('2026-08-01'), blacklistReason: 'falecimento' },
    });

    await expect(useCase.execute(dto as any)).rejects.toThrow(/blacklist/);
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('recusa emitir cobrança com desconto pendente de aprovação, sem persistir nada', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      discountApprovalStatus: 'PENDING',
    });

    await expect(useCase.execute(dto as any)).rejects.toThrow(/aguardando aprovação/);
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('retorna a cobrança ativa existente sem chamar o PayPal', async () => {
    (chargesRepository.findActiveByIdempotencyKey as jest.Mock).mockResolvedValue({ id: 'charge-existing' });

    const result = await useCase.execute(dto);

    expect(result).toEqual({ id: 'charge-existing' });
    expect(paypalOrders.createOrder).not.toHaveBeenCalled();
  });

  it('cria a Charge PENDING antes de chamar o PayPal (precisa do id pro return_url)', async () => {
    await useCase.execute(dto);

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        gateway: 'PAYPAL',
        charge: expect.objectContaining({ method: 'CREDIT_CARD', gateway: 'PAYPAL' }),
      }),
    );
    const createOrderCall = (paypalOrders.createOrder as jest.Mock).mock.calls[0][0];
    expect(createOrderCall.returnUrl).toContain('/charge/charge-1/paypal-return?t=');
    expect(createOrderCall.cancelUrl).toContain('/charge/charge-1?token=');
  });

  it('grava externalChargeId e checkoutUrl retornados pelo PayPal na Charge já criada', async () => {
    const result = await useCase.execute(dto);

    expect(chargesRepository.setCheckoutInfo).toHaveBeenCalledWith('charge-1', {
      externalChargeId: 'order-1',
      checkoutUrl: 'https://paypal.com/approve/order-1',
    });
    expect(result).toEqual({ id: 'charge-1', checkoutUrl: 'https://paypal.com/approve/order-1' });
  });

  it('repassa a currency informada pro repository e pro adapter do PayPal', async () => {
    await useCase.execute({ ...dto, currency: 'USD' });

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'USD' }),
    );
    const createOrderCall = (paypalOrders.createOrder as jest.Mock).mock.calls[0][0];
    expect(createOrderCall.currency).toBe('USD');
  });

  it('marca a Charge como FAILED se o PayPal recusar a criação da order', async () => {
    (paypalOrders.createOrder as jest.Mock).mockRejectedValue(new Error('boom'));

    await expect(useCase.execute(dto)).rejects.toThrow();

    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith(
      'charge-1',
      'FAILED',
      expect.anything(),
    );
    expect(chargesRepository.setCheckoutInfo).not.toHaveBeenCalled();
  });
});
