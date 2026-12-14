import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { SubmitPublicCieloCardPaymentUseCase } from './submit-public-cielo-card-payment.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloAdapter } from '../infra/cielo.adapter';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';
import { PUBLIC_CARD_ATTEMPTS_MAX, PUBLIC_CARD_ATTEMPTS_WINDOW_MS } from '../domain/public-card-attempt-rules';
import { CieloPermanentError } from '../../../infra/cielo/cielo-errors';

describe('SubmitPublicCieloCardPaymentUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let cielo: Partial<CieloAdapter>;
  let useCase: SubmitPublicCieloCardPaymentUseCase;

  const card = {
    number: '4551870000000183',
    holder: 'FULANO',
    expirationDate: '12/2030',
    securityCode: '123',
    brand: 'Visa' as const,
  };

  const pendingCieloCharge = {
    id: 'charge-1',
    method: 'CREDIT_CARD',
    gateway: 'CIELO',
    status: 'PENDING',
    amount: 500,
    idempotencyKey: 'key-abc',
    payment: { customer: { name: 'Fulano', email: 'a@b.com' } },
  };

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = 'a'.repeat(64);
    chargesRepository = {
      findByIdWithCustomer: jest.fn().mockResolvedValue(pendingCieloCharge),
      resolveWithGatewayResult: jest.fn().mockResolvedValue({
        id: 'charge-1',
        method: 'CREDIT_CARD',
        status: 'CONFIRMED',
        amount: 500,
      }),
      linkCieloRecurringToken: jest.fn().mockResolvedValue(undefined),
      reservePublicCardAttempt: jest.fn().mockResolvedValue('attempt-1'),
      finishPublicCardAttempt: jest.fn().mockResolvedValue(undefined),
    };
    cielo = {
      createCardCharge: jest.fn().mockResolvedValue({
        externalChargeId: 'pay_cielo_1',
        status: 'CONFIRMED',
        raw: { payment: { paymentId: 'pay_cielo_1', status: 2 } },
      }),
    };
    useCase = new SubmitPublicCieloCardPaymentUseCase(
      chargesRepository as ChargesRepository,
      cielo as CieloAdapter,
    );
  });

  it('rejeita quando o token é inválido', async () => {
    await expect(useCase.execute('charge-1', 'token-invalido', card)).rejects.toThrow(UnauthorizedException);
    expect(chargesRepository.findByIdWithCustomer).not.toHaveBeenCalled();
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1', token, card)).rejects.toThrow(NotFoundException);
  });

  it('lança ConflictException quando a cobrança não é cartão Cielo pendente/falhada', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({
      ...pendingCieloCharge,
      status: 'CONFIRMED',
    });

    await expect(useCase.execute('charge-1', token, card)).rejects.toThrow(ConflictException);
    expect(cielo.createCardCharge).not.toHaveBeenCalled();
  });

  it('cobra o valor exato da cobrança pendente já configurada pelo operador (nunca um valor do cliente)', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');

    await useCase.execute('charge-1', token, card);

    expect(cielo.createCardCharge).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 500, card, customer: { name: 'Fulano', email: 'a@b.com' }, installments: 1 }),
    );
  });

  it('usa o número de parcelas que o operador definiu ao criar a cobrança (guardado em metadata)', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({
      ...pendingCieloCharge,
      metadata: { installments: 6 },
    });

    await useCase.execute('charge-1', token, card);

    expect(cielo.createCardCharge).toHaveBeenCalledWith(expect.objectContaining({ installments: 6 }));
  });

  it('resolve a MESMA cobrança (não cria uma nova) com o resultado da Cielo', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');

    await useCase.execute('charge-1', token, card);

    expect(chargesRepository.resolveWithGatewayResult).toHaveBeenCalledWith('charge-1', {
      externalChargeId: 'pay_cielo_1',
      status: 'CONFIRMED',
      raw: { payment: { paymentId: 'pay_cielo_1', status: 2 } },
    });
  });

  it('permite retry sobre uma cobrança que já falhou antes (status FAILED)', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({
      ...pendingCieloCharge,
      status: 'FAILED',
    });

    await useCase.execute('charge-1', token, card);

    expect(cielo.createCardCharge).toHaveBeenCalled();
  });

  it('não permite reaproveitar uma cobrança já CONFIRMED', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({
      ...pendingCieloCharge,
      status: 'CONFIRMED',
    });

    await expect(useCase.execute('charge-1', token, card)).rejects.toThrow(ConflictException);
  });

  it('rejeita quando a cobrança não é de cartão Cielo (ex.: PIX)', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({
      ...pendingCieloCharge,
      method: 'PIX',
      gateway: 'ASAAS',
    });

    await expect(useCase.execute('charge-1', token, card)).rejects.toThrow(ConflictException);
  });

  it('não pede tokenização (saveCard) no parcelado normal (metadata sem totalCycles)', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');

    await useCase.execute('charge-1', token, card);

    expect(cielo.createCardCharge).toHaveBeenCalledWith(expect.objectContaining({ saveCard: false }));
    expect(chargesRepository.linkCieloRecurringToken).not.toHaveBeenCalled();
  });

  it('pede tokenização (saveCard) no 1º ciclo de uma cobrança recorrente (metadata com totalCycles)', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({
      ...pendingCieloCharge,
      metadata: { cycleIndex: 1, totalCycles: 3 },
      negotiationChargePlanId: 'plan-1',
    });
    (cielo.createCardCharge as jest.Mock).mockResolvedValue({
      externalChargeId: 'pay_cielo_1',
      status: 'CONFIRMED',
      raw: {},
      cardToken: 'token-abc',
    });

    await useCase.execute('charge-1', token, card);

    expect(cielo.createCardCharge).toHaveBeenCalledWith(expect.objectContaining({ saveCard: true }));
    expect(chargesRepository.linkCieloRecurringToken).toHaveBeenCalledWith('plan-1', 'token-abc', 'charge-1');
  });

  it('não propaga token quando a Cielo não tokenizou (sem cardToken na resposta)', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({
      ...pendingCieloCharge,
      metadata: { cycleIndex: 1, totalCycles: 3 },
      negotiationChargePlanId: 'plan-1',
    });

    await useCase.execute('charge-1', token, card);

    expect(chargesRepository.linkCieloRecurringToken).not.toHaveBeenCalled();
  });

  it('retorna só um resumo seguro, sem externalChargeId/metadata', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');

    const result = await useCase.execute('charge-1', token, card);

    expect(result).toEqual({ id: 'charge-1', method: 'CREDIT_CARD', status: 'CONFIRMED', amount: 500 });
  });

  it('rejeita cobrança Cielo recorrente MANUAL — nunca resolvida por link público', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({
      ...pendingCieloCharge,
      metadata: { cycleIndex: 1, totalCycles: 3, manual: true },
    });

    await expect(useCase.execute('charge-1', token, card)).rejects.toThrow(ConflictException);
    expect(cielo.createCardCharge).not.toHaveBeenCalled();
  });

  describe('limite por cobrança no banco (OBS-003)', () => {
    it('reserva a tentativa com o limite da regra antes de chamar a Cielo', async () => {
      const { token } = generateCheckoutLinkToken('charge-1');
      await useCase.execute('charge-1', token, card);

      expect(chargesRepository.reservePublicCardAttempt).toHaveBeenCalledWith('charge-1', {
        max: PUBLIC_CARD_ATTEMPTS_MAX,
        windowMs: PUBLIC_CARD_ATTEMPTS_WINDOW_MS,
        inProgressCode: 'PUBLIC_CARD_IN_PROGRESS',
      });
      expect((chargesRepository.reservePublicCardAttempt as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
        (cielo.createCardCharge as jest.Mock).mock.invocationCallOrder[0],
      );
      expect(chargesRepository.finishPublicCardAttempt).toHaveBeenCalledWith('attempt-1', { status: 'SUCCEEDED' });
    });

    it('cota esgotada: 429 e a Cielo não é chamada', async () => {
      const { token } = generateCheckoutLinkToken('charge-1');
      (chargesRepository.reservePublicCardAttempt as jest.Mock).mockResolvedValue(null);

      await expect(useCase.execute('charge-1', token, card)).rejects.toMatchObject({ status: 429 });
      expect(cielo.createCardCharge).not.toHaveBeenCalled();
      expect(chargesRepository.resolveWithGatewayResult).not.toHaveBeenCalled();
    });

    it('token inválido ou cobrança fora de estado não gastam cota', async () => {
      await expect(useCase.execute('charge-1', 'token-invalido', card)).rejects.toThrow(UnauthorizedException);
      const { token } = generateCheckoutLinkToken('charge-1');
      (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({ ...pendingCieloCharge, status: 'CONFIRMED' });
      await expect(useCase.execute('charge-1', token, card)).rejects.toThrow();
      expect(chargesRepository.reservePublicCardAttempt).not.toHaveBeenCalled();
    });

    it('cartão recusado pela Cielo vira tentativa REJECTED', async () => {
      const { token } = generateCheckoutLinkToken('charge-1');
      (cielo.createCardCharge as jest.Mock).mockResolvedValue({ externalChargeId: 'x', status: 'FAILED', raw: {} });
      await useCase.execute('charge-1', token, card);
      expect(chargesRepository.finishPublicCardAttempt).toHaveBeenCalledWith('attempt-1', { status: 'REJECTED' });
    });

    it('erro da Cielo: grava ERROR com a mensagem genérica (nunca dado de cartão) e devolve o mesmo erro', async () => {
      const { token } = generateCheckoutLinkToken('charge-1');
      (cielo.createCardCharge as jest.Mock).mockRejectedValue(new CieloPermanentError(400, { card: card.number }));

      await expect(useCase.execute('charge-1', token, card)).rejects.toMatchObject({ status: 422 });
      const [, gravado] = (chargesRepository.finishPublicCardAttempt as jest.Mock).mock.calls[0];
      expect(gravado).toEqual({ status: 'ERROR', errorCode: '422', errorMessage: expect.any(String) });
      expect(JSON.stringify(gravado)).not.toContain(card.number);
    });

    it('falha ao registrar o desfecho não troca a resposta ao cliente', async () => {
      const { token } = generateCheckoutLinkToken('charge-1');
      (chargesRepository.finishPublicCardAttempt as jest.Mock).mockRejectedValue(new Error('db fora'));
      await expect(useCase.execute('charge-1', token, card)).resolves.toMatchObject({ status: 'CONFIRMED' });
    });
  });
});
