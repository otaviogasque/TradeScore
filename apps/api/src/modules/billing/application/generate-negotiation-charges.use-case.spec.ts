import { NotFoundException } from '@nestjs/common';
import { GenerateNegotiationChargesUseCase } from './generate-negotiation-charges.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { CreatePixChargeUseCase } from './create-pix-charge.use-case';
import { CreateBoletoChargeUseCase } from './create-boleto-charge.use-case';
import { CreateCardChargeUseCase } from './create-card-charge.use-case';
import { CreatePendingCieloCardChargeUseCase } from './create-pending-cielo-card-charge.use-case';
import { CreateCieloRecurringChargeUseCase } from './create-cielo-recurring-charge.use-case';
import { CreatePaypalOrderChargeUseCase } from './create-paypal-order-charge.use-case';
import { CreatePaypalSubscriptionChargeUseCase } from './create-paypal-subscription-charge.use-case';
import { PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';
import { AsaasTransientError } from '../../../infra/asaas/asaas-errors';
import { FxRatesAdapter } from '../infra/fx-rates.adapter';
import { NegotiationApprovalService } from '../../negotiations/application/negotiation-approval.service';

describe('GenerateNegotiationChargesUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let negotiationChargePlansRepository: Partial<NegotiationChargePlansRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let createPixChargeUseCase: Partial<CreatePixChargeUseCase>;
  let createBoletoChargeUseCase: Partial<CreateBoletoChargeUseCase>;
  let createCardChargeUseCase: Partial<CreateCardChargeUseCase>;
  let createPendingCieloCardChargeUseCase: Partial<CreatePendingCieloCardChargeUseCase>;
  let createCieloRecurringChargeUseCase: Partial<CreateCieloRecurringChargeUseCase>;
  let createPaypalOrderChargeUseCase: Partial<CreatePaypalOrderChargeUseCase>;
  let createPaypalSubscriptionChargeUseCase: Partial<CreatePaypalSubscriptionChargeUseCase>;
  let gateway: Partial<PaymentGatewayAdapter>;
  let fxRates: { getRates: jest.Mock };
  let negotiationApprovalService: { requestInstallmentsApproval: jest.Mock };
  let useCase: GenerateNegotiationChargesUseCase;

  // Termo já OK e sem entrada: os testes de roteamento por gateway emitem o boleto
  // na hora. O adiamento dos boletos futuros tem o próprio describe, mais abaixo.
  const negotiation = {
    id: 'neg-1',
    customerId: 'cust-1',
    termStatus: 'OK',
    customer: { id: 'cust-1', name: 'Fulano', cpfCnpj: '123', email: 'a@b.com', phone: '119' },
  };

  beforeEach(() => {
    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    negotiationChargePlansRepository = {
      create: jest.fn().mockImplementation((data) => Promise.resolve({ id: 'plan-1', ...data, status: 'PENDING' })),
      updateStatus: jest.fn().mockImplementation((id, status) => Promise.resolve({ id, status })),
      // Por padrão a negociação ainda não tem plano nenhum — é o caso normal.
      findAllByNegotiationId: jest.fn().mockResolvedValue([]),
    };
    // Imita o repositório de verdade: relê os planos (aqui, os mesmos de
    // findAllByNegotiationId), aplica a regra recebida e só então cria um a um.
    negotiationChargePlansRepository.createClaimingNegotiation = jest.fn(async (negotiationId, inputs, assertLivre) => {
      assertLivre(await (negotiationChargePlansRepository.findAllByNegotiationId as jest.Mock)(negotiationId));
      const criados = [];
      for (const data of inputs) criados.push(await (negotiationChargePlansRepository.create as jest.Mock)(data));
      return criados;
    }) as any;
    chargesRepository = {
      linkToPlan: jest.fn().mockResolvedValue(undefined),
      // Por padrão finge que não existe cobrança manual anterior — o teste de
      // idempotência sobrescreve para simular um lote já criado.
      findAllActiveByBatchKey: jest.fn().mockResolvedValue([]),
    };
    paymentsRepository = { createWithCharges: jest.fn() };
    createPixChargeUseCase = { execute: jest.fn().mockResolvedValue({ id: 'charge-pix' }) };
    createBoletoChargeUseCase = { execute: jest.fn().mockResolvedValue({ id: 'charge-boleto' }) };
    createCardChargeUseCase = { execute: jest.fn().mockResolvedValue({ id: 'charge-card' }) };
    createPendingCieloCardChargeUseCase = {
      execute: jest.fn().mockResolvedValue({ id: 'charge-cielo-pending', status: 'PENDING', gateway: 'CIELO' }),
    };
    createCieloRecurringChargeUseCase = {
      execute: jest.fn().mockResolvedValue({
        charges: [
          { id: 'charge-cielo-rec-1', status: 'PENDING', gateway: 'CIELO' },
          { id: 'charge-cielo-rec-2', status: 'PENDING', gateway: 'CIELO' },
        ],
      }),
    };
    createPaypalOrderChargeUseCase = {
      execute: jest.fn().mockResolvedValue({ id: 'charge-paypal-order', status: 'PENDING', gateway: 'PAYPAL' }),
    };
    createPaypalSubscriptionChargeUseCase = {
      execute: jest.fn().mockResolvedValue({
        charges: [
          { id: 'charge-paypal-sub-1', status: 'PENDING', gateway: 'PAYPAL' },
          { id: 'charge-paypal-sub-2', status: 'PENDING', gateway: 'PAYPAL' },
        ],
      }),
    };
    gateway = {
      createBoletoInstallmentCharges: jest.fn(),
      createCardInstallmentCharges: jest.fn(),
    };
    // 1 BRL = 0,20 USD: R$ 1.000 = US$ 200.
    fxRates = { getRates: jest.fn().mockResolvedValue({ BRL: 1, USD: 0.2, EUR: 0.18, GBP: 0.15 }) };
    negotiationApprovalService = { requestInstallmentsApproval: jest.fn().mockResolvedValue({}) };

    useCase = new GenerateNegotiationChargesUseCase(
      negotiationsRepository as NegotiationsRepository,
      negotiationChargePlansRepository as NegotiationChargePlansRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
      createPixChargeUseCase as CreatePixChargeUseCase,
      createBoletoChargeUseCase as CreateBoletoChargeUseCase,
      createCardChargeUseCase as CreateCardChargeUseCase,
      createPendingCieloCardChargeUseCase as CreatePendingCieloCardChargeUseCase,
      createCieloRecurringChargeUseCase as CreateCieloRecurringChargeUseCase,
      createPaypalOrderChargeUseCase as CreatePaypalOrderChargeUseCase,
      createPaypalSubscriptionChargeUseCase as CreatePaypalSubscriptionChargeUseCase,
      gateway as PaymentGatewayAdapter,
      fxRates as unknown as FxRatesAdapter,
      negotiationApprovalService as unknown as NegotiationApprovalService,
    );
  });

  // A soma dos itens tem de ser o valor proposto (assertChargesMatchProposedAmount).
  // Os testes de roteamento por gateway não são sobre isso, então a negociação
  // devolvida já vem com o valor que fecha com o pedido.
  const gerar = (items: any[]) => {
    // Item em moeda estrangeira entra convertido pela cotação do mock (USD 0,20).
    const taxas: Record<string, number> = { USD: 0.2, EUR: 0.18, GBP: 0.15 };
    const proposedAmount = items.reduce((soma, i) => soma + (i.currency && i.currency !== 'BRL' ? i.totalValue / taxas[i.currency] : i.totalValue), 0);
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ ...negotiation, proposedAmount });
    return useCase.execute('neg-1', items);
  };

  describe('o que recusa o pedido inteiro, antes de qualquer gateway', () => {
    const pix = { method: 'PIX' as const, totalValue: 500, installments: 1, firstDueDate: '2026-10-10' };
    const comNegociacao = (extra: Record<string, unknown>) =>
      (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ ...negotiation, proposedAmount: 500, ...extra });

    const nenhumGatewayChamado = () => {
      expect(negotiationChargePlansRepository.create).not.toHaveBeenCalled();
      expect(createPixChargeUseCase.execute).not.toHaveBeenCalled();
    };

    it('desconto recusado bloqueia', async () => {
      comNegociacao({ discountApprovalStatus: 'REJECTED' });
      await expect(useCase.execute('neg-1', [pix])).rejects.toThrow(/recusado/);
      nenhumGatewayChamado();
    });

    it.each(['CANCELLED', 'COMPLETED'])('negociação %s bloqueia', async (status) => {
      comNegociacao({ status });
      await expect(useCase.execute('neg-1', [pix])).rejects.toThrow(/não recebe cobrança nova/);
      nenhumGatewayChamado();
    });

    it('soma diferente do valor proposto bloqueia — inclusive para menos', async () => {
      comNegociacao({ proposedAmount: '1498.00' });
      await expect(useCase.execute('neg-1', [{ ...pix, totalValue: 749 }])).rejects.toThrow(/precisa ser igual/);
      nenhumGatewayChamado();
    });

    it('soma igual ao valor proposto (Decimal como string) passa', async () => {
      comNegociacao({ proposedAmount: '1498.00' });
      await useCase.execute('neg-1', [
        { ...pix, totalValue: 749.5 },
        { ...pix, method: 'BOLETO', totalValue: 748.5 },
      ]);
      expect(negotiationChargePlansRepository.create).toHaveBeenCalledTimes(2);
    });

    it('já ter plano GENERATED bloqueia (evita cobrança em dobro)', async () => {
      comNegociacao({});
      (negotiationChargePlansRepository.findAllByNegotiationId as jest.Mock).mockResolvedValue([{ status: 'GENERATED' }]);
      await expect(useCase.execute('neg-1', [pix])).rejects.toThrow(/já tem cobranças geradas/);
      nenhumGatewayChamado();
    });

    // OBS-002 (10/11/2026): duas requisições simultâneas com itens diferentes
    // passavam pela checagem antes de qualquer uma gravar plano.
    it('outra geração em andamento (plano PENDING recente) bloqueia', async () => {
      comNegociacao({});
      (negotiationChargePlansRepository.findAllByNegotiationId as jest.Mock).mockResolvedValue([
        { status: 'PENDING', updatedAt: new Date() },
      ]);
      await expect(useCase.execute('neg-1', [pix])).rejects.toThrow(/já estão sendo geradas/);
      expect(negotiationChargePlansRepository.create).not.toHaveBeenCalled();
      nenhumGatewayChamado();
    });

    it('a segunda requisição que perde a corrida é recusada dentro da trava, sem gateway', async () => {
      comNegociacao({});
      // Pré-checagem vê a negociação vazia; ao reler com a trava, a primeira
      // requisição já gravou os planos dela.
      (negotiationChargePlansRepository.findAllByNegotiationId as jest.Mock)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ status: 'PENDING', updatedAt: new Date() }]);
      await expect(useCase.execute('neg-1', [pix])).rejects.toThrow(/já estão sendo geradas/);
      expect(negotiationChargePlansRepository.create).not.toHaveBeenCalled();
      nenhumGatewayChamado();
    });

    it('plano PENDING abandonado (função morreu no meio) não trava para sempre', async () => {
      comNegociacao({});
      (negotiationChargePlansRepository.findAllByNegotiationId as jest.Mock).mockResolvedValue([
        { status: 'PENDING', updatedAt: new Date(Date.now() - 11 * 60 * 1000) },
      ]);
      await expect(useCase.execute('neg-1', [pix])).resolves.toBeDefined();
      expect(negotiationChargePlansRepository.create).toHaveBeenCalledTimes(1);
    });

    describe('parcelamento em 24x ou mais', () => {
      // Entrada PIX 1x + boleto 23x = 24 parcelas no total.
      const entradaMaisBoleto = [
        { ...pix, totalValue: 100 },
        { method: 'BOLETO' as const, totalValue: 400, installments: 23, firstDueDate: '2026-11-10' },
      ];

      it('sem aprovação: manda para aprovação e não gera nada', async () => {
        comNegociacao({ plannedInstallments: 12, discountApprovalStatus: null });
        await expect(useCase.execute('neg-1', entradaMaisBoleto)).rejects.toThrow(/24x exige aprovação/);
        expect(negotiationApprovalService.requestInstallmentsApproval).toHaveBeenCalledWith('neg-1', 24, 'Fulano');
        nenhumGatewayChamado();
      });

      it('aprovada para 24x: gera normalmente', async () => {
        comNegociacao({ plannedInstallments: 24, discountApprovalStatus: 'APPROVED' });
        (gateway.createBoletoInstallmentCharges as jest.Mock).mockResolvedValue([]);
        (paymentsRepository.createWithCharges as jest.Mock).mockResolvedValue({ charges: [] });
        await useCase.execute('neg-1', entradaMaisBoleto);
        expect(negotiationApprovalService.requestInstallmentsApproval).not.toHaveBeenCalled();
        expect(negotiationChargePlansRepository.create).toHaveBeenCalledTimes(2);
      });

      it('pendente de aprovação: continua bloqueada pela mensagem de parcelamento', async () => {
        comNegociacao({ plannedInstallments: 24, discountApprovalStatus: 'PENDING' });
        await expect(useCase.execute('neg-1', entradaMaisBoleto)).rejects.toThrow(/parcelamento em 24x aguardando aprovação/);
        expect(negotiationApprovalService.requestInstallmentsApproval).not.toHaveBeenCalled();
        nenhumGatewayChamado();
      });

      it('abaixo de 24x não pede aprovação', async () => {
        comNegociacao({ plannedInstallments: 23, discountApprovalStatus: null });
        await useCase.execute('neg-1', [pix]);
        expect(negotiationApprovalService.requestInstallmentsApproval).not.toHaveBeenCalled();
      });
    });

    // VULN-006: a soma pulava itens em moeda estrangeira. Um cartão PayPal em
    // dólar cobrava qualquer valor numa negociação de R$ 1.000.
    describe('cartão PayPal em moeda estrangeira (VULN-006)', () => {
      const paypalUsd = (totalValue: number) => ({
        method: 'CREDIT_CARD' as const, totalValue, installments: 1, firstDueDate: '2026-10-10',
        gateway: 'PAYPAL' as const, currency: 'USD' as const,
      });

      it('US$ 20 numa negociação de R$ 1.000 (90% de desconto) é recusado', async () => {
        comNegociacao({ proposedAmount: '1000.00' });
        await expect(useCase.execute('neg-1', [paypalUsd(20)])).rejects.toThrow(/precisa ser igual/);
        nenhumGatewayChamado();
        expect(createPaypalOrderChargeUseCase.execute).not.toHaveBeenCalled();
      });

      it('US$ 200 (= R$ 1.000 na cotação do dia) passa', async () => {
        comNegociacao({ proposedAmount: '1000.00' });
        await useCase.execute('neg-1', [paypalUsd(200)]);
        expect(createPaypalOrderChargeUseCase.execute).toHaveBeenCalled();
      });

      it('cotação de outra hora (até 2% de diferença) passa', async () => {
        comNegociacao({ proposedAmount: '1000.00' });
        await useCase.execute('neg-1', [paypalUsd(197)]); // R$ 985 na cotação do servidor
        expect(createPaypalOrderChargeUseCase.execute).toHaveBeenCalled();
      });

      it('sem cotação disponível, recusa em vez de liberar', async () => {
        comNegociacao({ proposedAmount: '1000.00' });
        fxRates.getRates.mockResolvedValue(null);
        await expect(useCase.execute('neg-1', [paypalUsd(200)])).rejects.toThrow(/cotação/);
        nenhumGatewayChamado();
      });

      it('pedido só em reais não busca cotação', async () => {
        comNegociacao({});
        await useCase.execute('neg-1', [pix]);
        expect(fxRates.getRates).not.toHaveBeenCalled();
      });
    });

    it('plano anterior FAILED ou SKIPPED não bloqueia — é a nova tentativa', async () => {
      comNegociacao({});
      (negotiationChargePlansRepository.findAllByNegotiationId as jest.Mock).mockResolvedValue([
        { status: 'FAILED' },
        { status: 'SKIPPED' },
      ]);
      await useCase.execute('neg-1', [pix]);
      expect(createPixChargeUseCase.execute).toHaveBeenCalled();
    });
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('neg-1', [])).rejects.toThrow(NotFoundException);
  });

  it('PIX sempre gera cobrança única, mesmo com installments > 1, e vincula ao plano', async () => {
    const result = await gerar([
      { method: 'PIX', totalValue: 500, installments: 3, firstDueDate: '2026-08-01' },
    ]);

    expect(createPixChargeUseCase.execute).toHaveBeenCalledWith({ negotiationId: 'neg-1', amount: 500, dueDate: '2026-08-01' });
    expect(chargesRepository.linkToPlan).toHaveBeenCalledWith('charge-pix', 'plan-1');
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'GENERATED');
    expect(result[0].charges).toEqual([{ id: 'charge-pix' }]);
  });

  it('boleto/cartão com installments <= 1 delega ao use-case existente (cobrança única)', async () => {
    const result = await gerar([
      { method: 'BOLETO', totalValue: 1000, installments: 1, firstDueDate: '2026-08-01' },
    ]);

    expect(createBoletoChargeUseCase.execute).toHaveBeenCalledWith({ negotiationId: 'neg-1', amount: 1000, dueDate: '2026-08-01' });
    expect(result[0].charges).toEqual([{ id: 'charge-boleto' }]);
  });

  it('boleto com installments > 1 usa o parcelamento nativo da Asaas e cria N charges num único Payment', async () => {
    (gateway.createBoletoInstallmentCharges as jest.Mock).mockResolvedValue([
      { externalChargeId: 'pay_1', boletoUrl: 'https://boleto/1', dueDate: '2026-08-01', status: 'PENDING', raw: {} },
      { externalChargeId: 'pay_2', boletoUrl: 'https://boleto/2', dueDate: '2026-09-01', status: 'PENDING', raw: {} },
    ]);
    (paymentsRepository.createWithCharges as jest.Mock).mockResolvedValue({
      payment: { id: 'payment-1' },
      charges: [{ id: 'charge-1' }, { id: 'charge-2' }],
    });

    const result = await gerar([
      { method: 'BOLETO', totalValue: 1200, installments: 2, firstDueDate: '2026-08-01' },
    ]);

    expect(gateway.createBoletoInstallmentCharges).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 600 }),
      2,
    );
    expect(paymentsRepository.createWithCharges).toHaveBeenCalledWith(
      expect.objectContaining({
        totalAmount: 1200,
        charges: [
          expect.objectContaining({ externalChargeId: 'pay_1', boletoUrl: 'https://boleto/1', negotiationChargePlanId: 'plan-1' }),
          expect.objectContaining({ externalChargeId: 'pay_2', boletoUrl: 'https://boleto/2', negotiationChargePlanId: 'plan-1' }),
        ],
      }),
    );
    expect(result[0].charges).toEqual([{ id: 'charge-1' }, { id: 'charge-2' }]);
  });

  it('método sem gateway (transferência bancária) fica SKIPPED, sem chamar nenhum use-case', async () => {
    const result = await gerar([
      { method: 'DEBIT_CARD', totalValue: 100, installments: 1, firstDueDate: '2026-08-01' },
    ]);

    expect(createPixChargeUseCase.execute).not.toHaveBeenCalled();
    expect(createBoletoChargeUseCase.execute).not.toHaveBeenCalled();
    expect(createCardChargeUseCase.execute).not.toHaveBeenCalled();
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'SKIPPED');
    expect(result[0].charges).toEqual([]);
  });

  it('gateway=MANUAL cria a(s) Charge(s) de verdade (gateway MANUAL, sem chamar nenhum use-case de gateway)', async () => {
    (paymentsRepository.createWithCharges as jest.Mock).mockResolvedValue({
      payment: { id: 'payment-manual' },
      charges: [{ id: 'charge-manual-1', gateway: 'MANUAL', status: 'PENDING' }],
    });

    const result = await gerar([
      { method: 'BANK_TRANSFER', totalValue: 500, installments: 1, firstDueDate: '2026-08-01', gateway: 'MANUAL' },
    ]);

    expect(paymentsRepository.createWithCharges).toHaveBeenCalledWith({
      customerId: 'cust-1',
      negotiationId: 'neg-1',
      totalAmount: 500,
      gateway: 'MANUAL',
      charges: [
        {
          method: 'BANK_TRANSFER',
          amount: 500,
          dueDate: new Date(Date.UTC(2026, 7, 1)),
          gateway: 'MANUAL',
          negotiationChargePlanId: 'plan-1',
          idempotencyKey: expect.any(String),
        },
      ],
    });
    expect(createPixChargeUseCase.execute).not.toHaveBeenCalled();
    expect(createBoletoChargeUseCase.execute).not.toHaveBeenCalled();
    expect(createCardChargeUseCase.execute).not.toHaveBeenCalled();
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'GENERATED');
    expect(result[0].charges).toEqual([{ id: 'charge-manual-1', gateway: 'MANUAL', status: 'PENDING' }]);
  });

  it('gateway=MANUAL parcelado gera uma Charge por parcela com vencimento mensal UTC-safe', async () => {
    (paymentsRepository.createWithCharges as jest.Mock).mockResolvedValue({
      payment: { id: 'payment-manual' },
      charges: [
        { id: 'charge-manual-1', gateway: 'MANUAL', status: 'PENDING' },
        { id: 'charge-manual-2', gateway: 'MANUAL', status: 'PENDING' },
        { id: 'charge-manual-3', gateway: 'MANUAL', status: 'PENDING' },
      ],
    });

    await gerar([
      { method: 'OTHER', totalValue: 300, installments: 3, firstDueDate: '2026-08-01', gateway: 'MANUAL' },
    ]);

    expect(paymentsRepository.createWithCharges).toHaveBeenCalledWith(
      expect.objectContaining({
        charges: [
          expect.objectContaining({ amount: 100, dueDate: new Date(Date.UTC(2026, 7, 1)) }),
          expect.objectContaining({ amount: 100, dueDate: new Date(Date.UTC(2026, 8, 1)) }),
          expect.objectContaining({ amount: 100, dueDate: new Date(Date.UTC(2026, 9, 1)) }),
        ],
      }),
    );
  });

  it('gateway=MANUAL não cria um segundo lote (idempotência) quando já existem charges ativas com a mesma chave', async () => {
    const existing = [{ id: 'charge-manual-existente', gateway: 'MANUAL', status: 'PENDING' }];
    (chargesRepository.findAllActiveByBatchKey as jest.Mock).mockResolvedValue(existing);

    const result = await gerar([
      { method: 'BANK_TRANSFER', totalValue: 500, installments: 1, firstDueDate: '2026-08-01', gateway: 'MANUAL' },
    ]);

    expect(paymentsRepository.createWithCharges).not.toHaveBeenCalled();
    expect(result[0].charges).toEqual(existing);
  });

  it('cartão com gateway=CIELO cria uma cobrança PENDENTE (sem dado de cartão) e vincula ao plano', async () => {
    const result = await gerar([
      { method: 'CREDIT_CARD', totalValue: 700, installments: 1, firstDueDate: '2026-08-01', gateway: 'CIELO' },
    ]);

    expect(createPendingCieloCardChargeUseCase.execute).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      amount: 700,
      installments: 1,
    });
    expect(chargesRepository.linkToPlan).toHaveBeenCalledWith('charge-cielo-pending', 'plan-1');
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'GENERATED');
    expect(createCardChargeUseCase.execute).not.toHaveBeenCalled();
    expect(gateway.createCardInstallmentCharges).not.toHaveBeenCalled();
    expect(result[0].charges).toEqual([{ id: 'charge-cielo-pending', status: 'PENDING', gateway: 'CIELO' }]);
  });

  it('cartão com gateway=CIELO e recurring=true cria N charges recorrentes, sem chamar o parcelado', async () => {
    const result = await gerar([
      { method: 'CREDIT_CARD', totalValue: 600, installments: 2, firstDueDate: '2026-08-01', gateway: 'CIELO', recurring: true },
    ]);

    expect(createCieloRecurringChargeUseCase.execute).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      totalValue: 600,
      installments: 2,
      firstDueDate: '2026-08-01',
      negotiationChargePlanId: 'plan-1',
    });
    expect(createPendingCieloCardChargeUseCase.execute).not.toHaveBeenCalled();
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'GENERATED');
    expect(result[0].charges).toEqual([
      { id: 'charge-cielo-rec-1', status: 'PENDING', gateway: 'CIELO' },
      { id: 'charge-cielo-rec-2', status: 'PENDING', gateway: 'CIELO' },
    ]);
  });

  it('cartão com gateway=CIELO, recurring=true e manual=true repassa manual pro use-case (recorrente manual)', async () => {
    const result = await gerar([
      { method: 'CREDIT_CARD', totalValue: 600, installments: 2, firstDueDate: '2026-08-01', gateway: 'CIELO', recurring: true, manual: true },
    ]);

    expect(createCieloRecurringChargeUseCase.execute).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      totalValue: 600,
      installments: 2,
      firstDueDate: '2026-08-01',
      negotiationChargePlanId: 'plan-1',
      manual: true,
    });
    expect(result[0].charges).toEqual([
      { id: 'charge-cielo-rec-1', status: 'PENDING', gateway: 'CIELO' },
      { id: 'charge-cielo-rec-2', status: 'PENDING', gateway: 'CIELO' },
    ]);
  });

  it('cartão com gateway=CIELO sem recurring (ou recurring=false) continua indo pro parcelado normal', async () => {
    const result = await gerar([
      { method: 'CREDIT_CARD', totalValue: 700, installments: 3, firstDueDate: '2026-08-01', gateway: 'CIELO', recurring: false },
    ]);

    expect(createPendingCieloCardChargeUseCase.execute).toHaveBeenCalled();
    expect(createCieloRecurringChargeUseCase.execute).not.toHaveBeenCalled();
    expect(result[0].charges).toEqual([{ id: 'charge-cielo-pending', status: 'PENDING', gateway: 'CIELO' }]);
  });

  it('cartão com gateway=CIELO e installments > 1 cria a cobrança PENDENTE com as parcelas escolhidas', async () => {
    const result = await gerar([
      { method: 'CREDIT_CARD', totalValue: 700, installments: 3, firstDueDate: '2026-08-01', gateway: 'CIELO' },
    ]);

    expect(createPendingCieloCardChargeUseCase.execute).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      amount: 700,
      installments: 3,
    });
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'GENERATED');
    expect(result[0].charges).toEqual([{ id: 'charge-cielo-pending', status: 'PENDING', gateway: 'CIELO' }]);
  });

  it('cartão com gateway=PAYPAL e installments <= 1 cria uma order à vista e vincula ao plano', async () => {
    const result = await gerar([
      { method: 'CREDIT_CARD', totalValue: 300, installments: 1, firstDueDate: '2026-08-01', gateway: 'PAYPAL' },
    ]);

    expect(createPaypalOrderChargeUseCase.execute).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      amount: 300,
      dueDate: '2026-08-01',
    });
    expect(chargesRepository.linkToPlan).toHaveBeenCalledWith('charge-paypal-order', 'plan-1');
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'GENERATED');
    expect(createPaypalSubscriptionChargeUseCase.execute).not.toHaveBeenCalled();
    expect(result[0].charges).toEqual([{ id: 'charge-paypal-order', status: 'PENDING', gateway: 'PAYPAL' }]);
  });

  it('cartão com gateway=PAYPAL e currency informada repassa a moeda pro use-case de order', async () => {
    await gerar([
      { method: 'CREDIT_CARD', totalValue: 300, installments: 1, firstDueDate: '2026-08-01', gateway: 'PAYPAL', currency: 'EUR' },
    ]);

    expect(createPaypalOrderChargeUseCase.execute).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      amount: 300,
      currency: 'EUR',
      // Sem valor em R$ na tela, o equivalente vem da cotação (€ 300 / 0,18).
      amountBrl: 1666.67,
      dueDate: '2026-08-01',
    });
  });

  it('moeda estrangeira: plano grava a moeda e o valor em R$ informado, e o link segue na moeda', async () => {
    await gerar([
      { method: 'CREDIT_CARD', totalValue: 200, installments: 1, firstDueDate: '2026-08-01', gateway: 'PAYPAL', currency: 'USD', totalValueBrl: 1005 },
    ]);

    expect(negotiationChargePlansRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ totalValue: 200, currency: 'USD', totalValueBrl: 1005 }),
    );
    expect(createPaypalOrderChargeUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 200, currency: 'USD', amountBrl: 1005 }),
    );
  });

  it('moeda estrangeira parcelada: a assinatura recebe o valor em R$', async () => {
    await gerar([
      { method: 'CREDIT_CARD', totalValue: 200, installments: 2, firstDueDate: '2026-08-01', gateway: 'PAYPAL', currency: 'USD', totalValueBrl: 1000 },
    ]);

    expect(createPaypalSubscriptionChargeUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ totalValue: 200, currency: 'USD', totalValueBrl: 1000 }),
    );
  });

  describe('forma manual internacional (Bic Angola)', () => {
    const emKwanza = {
      method: 'OTHER' as const, gateway: 'MANUAL' as const, totalValue: 180000, installments: 1,
      firstDueDate: '2026-08-01', currency: 'AOA' as const, totalValueBrl: 1000,
    };
    beforeEach(() => {
      // R$ 1 = Kz 180: Kz 180.000 = R$ 1.000.
      fxRates.getRates.mockResolvedValue({ BRL: 1, USD: 0.2, AOA: 180 });
      (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ ...negotiation, proposedAmount: 1000 });
      (paymentsRepository.createWithCharges as jest.Mock).mockResolvedValue({ charges: [] });
    });

    it('cobrança sai em kwanza e o valor em R$ vai junto no pagamento e no plano', async () => {
      await useCase.execute('neg-1', [emKwanza]);

      expect(paymentsRepository.createWithCharges).toHaveBeenCalledWith(
        expect.objectContaining({ totalAmount: 180000, currency: 'AOA', totalAmountBrl: 1000, gateway: 'MANUAL' }),
      );
      expect(negotiationChargePlansRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ totalValue: 180000, currency: 'AOA', totalValueBrl: 1000 }),
      );
    });

    it('PayPal não aceita kwanza', async () => {
      await expect(
        useCase.execute('neg-1', [{ ...emKwanza, method: 'CREDIT_CARD', gateway: 'PAYPAL' }]),
      ).rejects.toThrow(/kwanza/);
      expect(negotiationChargePlansRepository.create).not.toHaveBeenCalled();
    });

    it('moeda estrangeira em PIX é recusada (seria cobrada como reais)', async () => {
      await expect(
        useCase.execute('neg-1', [{ method: 'PIX', totalValue: 200, installments: 1, firstDueDate: '2026-08-01', currency: 'USD' }]),
      ).rejects.toThrow(/não é aceita/);
      expect(negotiationChargePlansRepository.create).not.toHaveBeenCalled();
    });

    it('forma manual em reais segue como sempre: sem moeda no pagamento', async () => {
      await gerar([{ method: 'OTHER', gateway: 'MANUAL', totalValue: 300, installments: 1, firstDueDate: '2026-08-01' }]);

      const [dados] = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0];
      expect(dados).not.toHaveProperty('currency');
    });
  });

  it('em reais, o plano não ganha moeda nem valor em R$', async () => {
    await gerar([{ method: 'PIX', totalValue: 300, installments: 1, firstDueDate: '2026-08-01' }]);

    const [dados] = (negotiationChargePlansRepository.create as jest.Mock).mock.calls[0];
    expect(dados).not.toHaveProperty('currency');
    expect(dados).not.toHaveProperty('totalValueBrl');
  });

  it('cartão com gateway=PAYPAL e installments > 1 cria uma assinatura recorrente (N charges já vinculadas ao plano)', async () => {
    const result = await gerar([
      { method: 'CREDIT_CARD', totalValue: 600, installments: 2, firstDueDate: '2026-08-01', gateway: 'PAYPAL' },
    ]);

    expect(createPaypalSubscriptionChargeUseCase.execute).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      totalValue: 600,
      installments: 2,
      firstDueDate: '2026-08-01',
      negotiationChargePlanId: 'plan-1',
    });
    expect(chargesRepository.linkToPlan).not.toHaveBeenCalled();
    expect(createPaypalOrderChargeUseCase.execute).not.toHaveBeenCalled();
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'GENERATED');
    expect(result[0].charges).toEqual([
      { id: 'charge-paypal-sub-1', status: 'PENDING', gateway: 'PAYPAL' },
      { id: 'charge-paypal-sub-2', status: 'PENDING', gateway: 'PAYPAL' },
    ]);
  });

  it('cartão com gateway=PAYPAL parcelado e currency informada repassa a moeda pro use-case de subscription', async () => {
    await gerar([
      { method: 'CREDIT_CARD', totalValue: 600, installments: 2, firstDueDate: '2026-08-01', gateway: 'PAYPAL', currency: 'GBP' },
    ]);

    expect(createPaypalSubscriptionChargeUseCase.execute).toHaveBeenCalledWith({
      negotiationId: 'neg-1',
      totalValue: 600,
      currency: 'GBP',
      // Equivalente em R$ pela cotação do mock (£ 600 / 0,15).
      totalValueBrl: 4000,
      installments: 2,
      firstDueDate: '2026-08-01',
      negotiationChargePlanId: 'plan-1',
    });
  });

  it('cartão sem gateway informado (padrão) continua indo para a Asaas, como antes', async () => {
    const result = await gerar([
      { method: 'CREDIT_CARD', totalValue: 400, installments: 1, firstDueDate: '2026-08-01' },
    ]);

    expect(createCardChargeUseCase.execute).toHaveBeenCalledWith({ negotiationId: 'neg-1', amount: 400, dueDate: '2026-08-01' });
    expect(createPendingCieloCardChargeUseCase.execute).not.toHaveBeenCalled();
    expect(result[0].charges).toEqual([{ id: 'charge-card' }]);
  });

  it('marca o plano como FAILED quando o gateway falha, mas continua processando os próximos itens', async () => {
    (createBoletoChargeUseCase.execute as jest.Mock).mockRejectedValue(new AsaasTransientError(500, {}));

    const result = await gerar([
      { method: 'BOLETO', totalValue: 1000, installments: 1, firstDueDate: '2026-08-01' },
      { method: 'PIX', totalValue: 200, installments: 1, firstDueDate: '2026-08-01' },
    ]);

    expect(result[0].plan.status).toBe('FAILED');
    expect(result[0].charges).toEqual([]);
    expect(createPixChargeUseCase.execute).toHaveBeenCalled();
    expect(result[1].charges).toEqual([{ id: 'charge-pix' }]);
  });

  // Fluxo da renegociação: entrada → termo OK → boletos futuros.
  describe('boletos futuros da renegociação', () => {
    const gerarCom = (extra: Record<string, unknown>, items: any[]) => {
      const proposedAmount = items.reduce((soma, i) => soma + i.totalValue, 0);
      (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ ...negotiation, proposedAmount, ...extra });
      return useCase.execute('neg-1', items);
    };
    const entradaPix = { method: 'PIX', totalValue: 300, installments: 1, firstDueDate: '2026-12-01', isDownPayment: true };
    const boletos = { method: 'BOLETO', totalValue: 1200, installments: 6, firstDueDate: '2027-01-10' };

    it('com entrada: cobra a entrada na hora e guarda os boletos (AWAITING_RELEASE), mesmo com termo OK', async () => {
      const result = await gerarCom({ termStatus: 'OK' }, [entradaPix, boletos]);

      expect(createPixChargeUseCase.execute).toHaveBeenCalledTimes(1);
      expect(gateway.createBoletoInstallmentCharges).not.toHaveBeenCalled();
      expect(negotiationChargePlansRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'PIX', isDownPayment: true }),
      );
      expect(negotiationChargePlansRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'BOLETO', status: 'AWAITING_RELEASE' }),
      );
      expect(result[1]).toEqual(expect.objectContaining({ charges: [], deferred: true }));
    });

    it('sem entrada e com termo pendente: o boleto espera o termo', async () => {
      await gerarCom({ termStatus: 'PENDING' }, [boletos]);

      expect(gateway.createBoletoInstallmentCharges).not.toHaveBeenCalled();
      expect(negotiationChargePlansRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'AWAITING_RELEASE' }),
      );
    });

    it('quitação com desconto em boleto único sai na hora, sem esperar o termo', async () => {
      await gerarCom(
        { termStatus: 'PENDING', plannedInstallments: 1, originalAmount: 1500, discountAmount: 300 },
        [{ method: 'BOLETO', totalValue: 1200, installments: 1, firstDueDate: '2026-12-10' }],
      );

      expect(createBoletoChargeUseCase.execute).toHaveBeenCalledTimes(1);
      expect(negotiationChargePlansRepository.create).not.toHaveBeenCalledWith(
        expect.objectContaining({ status: 'AWAITING_RELEASE' }),
      );
    });

    it('renegociação parcelada com desconto continua guardando os boletos até o termo', async () => {
      await gerarCom(
        { termStatus: 'PENDING', plannedInstallments: 6, originalAmount: 1500, discountAmount: 300 },
        [boletos],
      );

      expect(gateway.createBoletoInstallmentCharges).not.toHaveBeenCalled();
      expect(negotiationChargePlansRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'AWAITING_RELEASE' }),
      );
    });

    it('negociação salva como 1 parcela mas cobrada em várias não vira quitação', async () => {
      await gerarCom(
        { termStatus: 'PENDING', plannedInstallments: 1, originalAmount: 1500, discountAmount: 300 },
        [boletos],
      );

      expect(gateway.createBoletoInstallmentCharges).not.toHaveBeenCalled();
      expect(negotiationChargePlansRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'AWAITING_RELEASE' }),
      );
    });

    it('boleto de entrada nunca espera: é a entrada', async () => {
      await gerarCom({ termStatus: 'PENDING' }, [{ ...boletos, installments: 1, isDownPayment: true }]);

      expect(createBoletoChargeUseCase.execute).toHaveBeenCalledTimes(1);
      expect(negotiationChargePlansRepository.create).not.toHaveBeenCalledWith(
        expect.objectContaining({ status: 'AWAITING_RELEASE' }),
      );
    });

    it('PIX e boleto manual não esperam: só boleto de gateway é adiado', async () => {
      (paymentsRepository.createWithCharges as jest.Mock).mockResolvedValue({ payment: { id: 'p' }, charges: [{ id: 'c' }] });
      (chargesRepository.findAllActiveByBatchKey as jest.Mock).mockResolvedValue([]);
      await gerarCom({ termStatus: 'PENDING' }, [
        { method: 'PIX', totalValue: 100, installments: 1, firstDueDate: '2026-12-01' },
        { method: 'BOLETO', totalValue: 200, installments: 2, firstDueDate: '2026-12-01', gateway: 'MANUAL' },
      ]);

      expect(createPixChargeUseCase.execute).toHaveBeenCalledTimes(1);
      expect(paymentsRepository.createWithCharges).toHaveBeenCalledWith(expect.objectContaining({ gateway: 'MANUAL' }));
      expect(negotiationChargePlansRepository.create).not.toHaveBeenCalledWith(
        expect.objectContaining({ status: 'AWAITING_RELEASE' }),
      );
    });

    it('generateDeferredBoleto emite o boleto guardado com a data no formato da tela', async () => {
      (gateway.createBoletoInstallmentCharges as jest.Mock).mockResolvedValue([
        { externalChargeId: 'pay_1', boletoUrl: 'https://boleto/1', dueDate: '2027-01-10', status: 'PENDING', raw: {} },
      ]);
      (paymentsRepository.createWithCharges as jest.Mock).mockResolvedValue({ payment: { id: 'p' }, charges: [{ id: 'c1' }] });

      const result = await useCase.generateDeferredBoleto(
        negotiation as any,
        { id: 'plan-9', totalValue: 1200, installments: 6, firstDueDate: new Date('2027-01-10') },
        0,
      );

      expect(gateway.createBoletoInstallmentCharges).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 200, dueDate: '2027-01-10' }),
        6,
      );
      expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-9', 'GENERATED');
      expect(result.charges).toEqual([{ id: 'c1' }]);
    });

    it('generateDeferredBoleto marca FAILED e devolve o motivo quando o gateway recusa', async () => {
      (createBoletoChargeUseCase.execute as jest.Mock).mockRejectedValue(new AsaasTransientError(500, {}));

      const result = await useCase.generateDeferredBoleto(
        negotiation as any,
        { id: 'plan-9', totalValue: 500, installments: 1, firstDueDate: new Date('2027-01-10') },
        0,
      );

      expect(result.plan.status).toBe('FAILED');
      expect(result.error).toBeTruthy();
    });
  });

  // Caso relatado pela Cobrança: o aluno paga em dois PIX separados. Com valor e
  // data iguais, a chave de idempotência dos dois itens coincidia e o segundo
  // reaproveitava a cobrança do primeiro — só um PIX era gerado.
  describe('mesma forma de pagamento repetida na negociação', () => {
    const pix = { method: 'PIX' as const, totalValue: 500, installments: 1, firstDueDate: '2026-12-10' };

    it('dois PIX iguais viram duas cobranças, cada uma com seu índice de repetição', async () => {
      (createPixChargeUseCase.execute as jest.Mock)
        .mockResolvedValueOnce({ id: 'charge-pix-1' })
        .mockResolvedValueOnce({ id: 'charge-pix-2' });
      (negotiationChargePlansRepository.create as jest.Mock)
        .mockImplementationOnce((data) => Promise.resolve({ id: 'plan-1', ...data }))
        .mockImplementationOnce((data) => Promise.resolve({ id: 'plan-2', ...data }));

      const result = await gerar([pix, { ...pix }]);

      const calls = (createPixChargeUseCase.execute as jest.Mock).mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[0][1]).toBeUndefined();
      expect(calls[1][1]).toEqual({ repeatIndex: 1 });
      expect(chargesRepository.linkToPlan).toHaveBeenNthCalledWith(1, 'charge-pix-1', 'plan-1');
      expect(chargesRepository.linkToPlan).toHaveBeenNthCalledWith(2, 'charge-pix-2', 'plan-2');
      expect(result.map((r) => r.charges)).toEqual([[{ id: 'charge-pix-1' }], [{ id: 'charge-pix-2' }]]);
    });

    it('dois PIX com valor ou data diferentes não são repetição (índice 0 nos dois)', async () => {
      await gerar([pix, { ...pix, totalValue: 300 }, { ...pix, firstDueDate: '2026-12-20' }]);
      const calls = (createPixChargeUseCase.execute as jest.Mock).mock.calls;
      expect(calls.map((c) => c[1])).toEqual([undefined, undefined, undefined]);
    });

    it('ignora repeatIndex mandado pelo cliente', async () => {
      await gerar([{ ...pix, repeatIndex: 7 }]);
      expect((createPixChargeUseCase.execute as jest.Mock).mock.calls[0][1]).toBeUndefined();
    });

    it('forma manual repetida gera dois lotes com chaves diferentes', async () => {
      const manual = { method: 'BANK_TRANSFER' as const, gateway: 'MANUAL' as const, totalValue: 500, installments: 1, firstDueDate: '2026-12-10' };
      (paymentsRepository.createWithCharges as jest.Mock).mockResolvedValue({ charges: [{ id: 'c' }] });

      await gerar([manual, { ...manual }]);

      const keys = (chargesRepository.findAllActiveByBatchKey as jest.Mock).mock.calls.map((c) => c[0]);
      expect(keys).toHaveLength(2);
      expect(keys[0]).not.toEqual(keys[1]);
      expect(paymentsRepository.createWithCharges).toHaveBeenCalledTimes(2);
    });
  });
});
