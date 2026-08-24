import { NotFoundException } from '@nestjs/common';
import { CreatePaypalSubscriptionChargeUseCase } from './create-paypal-subscription-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { PaypalSubscriptionsAdapter } from '../infra/paypal-subscriptions.adapter';

describe('CreatePaypalSubscriptionChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let paypalSubscriptions: Partial<PaypalSubscriptionsAdapter>;
  let useCase: CreatePaypalSubscriptionChargeUseCase;

  const negotiation = {
    id: 'neg-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Fulano', cpfCnpj: '123', email: 'a@b.com', phone: '119' },
  };
  const input = {
    negotiationId: 'neg-1',
    totalValue: 600,
    installments: 3,
    firstDueDate: '2026-08-01',
    negotiationChargePlanId: 'plan-1',
  };
  const createdCharges = [
    { id: 'charge-1', amount: 200, status: 'PENDING' },
    { id: 'charge-2', amount: 200, status: 'PENDING' },
    { id: 'charge-3', amount: 200, status: 'PENDING' },
  ];

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = 'a'.repeat(64);
    process.env.CHECKOUT_PUBLIC_URL_SANDBOX = 'https://payment.tradestars.com.br';

    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    chargesRepository = {
      // Por padrão finge que não existe assinatura anterior — o teste de
      // idempotência sobrescreve para simular um lote já criado.
      findAllActiveByBatchKey: jest.fn().mockResolvedValue([]),
      applyStatusFromGateway: jest.fn(),
      linkSubscriptionCharges: jest.fn().mockResolvedValue({
        id: 'charge-1',
        amount: 200,
        status: 'PENDING',
        checkoutUrl: 'https://paypal.com/approve/sub-1',
      }),
    };
    paymentsRepository = {
      createWithCharges: jest.fn().mockResolvedValue({
        payment: { id: 'payment-1' },
        charges: createdCharges,
      }),
    };
    paypalSubscriptions = {
      createSubscription: jest.fn().mockResolvedValue({
        subscriptionId: 'sub-1',
        checkoutUrl: 'https://paypal.com/approve/sub-1',
        raw: {},
      }),
    };
    useCase = new CreatePaypalSubscriptionChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
      paypalSubscriptions as PaypalSubscriptionsAdapter,
    );
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute(input)).rejects.toThrow(NotFoundException);
  });

  // Cada rota de gateway é chamável direto, sem passar pelo CreateChargeUseCase —
  // as duas travas precisam existir em todas, senão a API contorna o que a tela
  // respeita.
  it('recusa emitir cobrança para cliente na blacklist, sem persistir nada', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      customer: { ...(negotiation as any).customer, name: 'Fulano', blacklistedAt: new Date('2026-08-01'), blacklistReason: 'falecimento' },
    });

    await expect(useCase.execute(input as any)).rejects.toThrow(/blacklist/);
    expect(paymentsRepository.createWithCharges).not.toHaveBeenCalled();
  });

  it('recusa emitir cobrança com desconto pendente de aprovação, sem persistir nada', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      discountApprovalStatus: 'PENDING',
    });

    await expect(useCase.execute(input as any)).rejects.toThrow(/aguardando aprovação/);
    expect(paymentsRepository.createWithCharges).not.toHaveBeenCalled();
  });

  it('cria uma Charge por ciclo, com vencimento mensal sequencial', async () => {
    await useCase.execute(input);

    const call = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0];
    expect(call.charges).toHaveLength(3);
    expect(call.charges[0].amount).toBe(200);
    expect(call.charges[0].dueDate.toISOString().slice(0, 10)).toBe('2026-08-01');
    expect(call.charges[1].dueDate.toISOString().slice(0, 10)).toBe('2026-09-01');
    expect(call.charges[2].dueDate.toISOString().slice(0, 10)).toBe('2026-10-01');
    expect(call.charges.every((c: any) => c.negotiationChargePlanId === 'plan-1')).toBe(true);
  });

  it('cria a assinatura no PayPal usando o id da primeira Charge no return_url', async () => {
    await useCase.execute(input);

    const call = (paypalSubscriptions.createSubscription as jest.Mock).mock.calls[0][0];
    expect(call.totalCycles).toBe(3);
    expect(call.installmentAmount).toBe(200);
    expect(call.returnUrl).toContain('/charge/charge-1/paypal-subscription-return?t=');
    expect(call.cancelUrl).toContain('/charge/charge-1?token=');
  });

  it('grava o subscriptionId/checkoutUrl nas charges já criadas e devolve todas', async () => {
    const result = await useCase.execute(input);

    expect(chargesRepository.linkSubscriptionCharges).toHaveBeenCalledWith(
      ['charge-1', 'charge-2', 'charge-3'],
      { subscriptionId: 'sub-1', checkoutUrl: 'https://paypal.com/approve/sub-1' },
    );
    expect(result.charges).toHaveLength(3);
    expect(result.charges[0]).toEqual(expect.objectContaining({ id: 'charge-1', checkoutUrl: 'https://paypal.com/approve/sub-1' }));
  });

  it('repassa a currency informada pro repository e pro adapter do PayPal', async () => {
    await useCase.execute({ ...input, currency: 'GBP' });

    expect(paymentsRepository.createWithCharges).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'GBP' }),
    );
    const call = (paypalSubscriptions.createSubscription as jest.Mock).mock.calls[0][0];
    expect(call.currency).toBe('GBP');
  });

  it('marca todas as charges como FAILED se o PayPal recusar a criação da assinatura', async () => {
    (paypalSubscriptions.createSubscription as jest.Mock).mockRejectedValue(new Error('boom'));

    await expect(useCase.execute(input)).rejects.toThrow();

    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledTimes(3);
    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith('charge-1', 'FAILED', expect.anything());
    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith('charge-2', 'FAILED', expect.anything());
    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith('charge-3', 'FAILED', expect.anything());
    expect(chargesRepository.linkSubscriptionCharges).not.toHaveBeenCalled();
  });

  it('grava uma idempotencyKey ÚNICA por charge (prefixo = externalReference, sufixo por índice de ciclo)', async () => {
    await useCase.execute(input);

    const call = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0];
    const keys = call.charges.map((c: any) => c.idempotencyKey);
    // Únicas entre si — permite unique de verdade no banco (ver migração).
    expect(new Set(keys).size).toBe(keys.length);
    // Mesmo prefixo (externalReference) — é isso que agrupa o lote na busca por idempotência.
    const prefixes = new Set(keys.map((k: string) => k.split(':')[0]));
    expect(prefixes.size).toBe(1);
  });

  it('não cria uma segunda assinatura (idempotência) quando já existem charges ativas com a mesma chave — evita cobrar o cliente duas vezes por mês', async () => {
    (chargesRepository.findAllActiveByBatchKey as jest.Mock).mockResolvedValue(createdCharges);

    const result = await useCase.execute(input);

    expect(paymentsRepository.createWithCharges).not.toHaveBeenCalled();
    expect(paypalSubscriptions.createSubscription).not.toHaveBeenCalled();
    expect(result.charges).toEqual(createdCharges);
  });
});
