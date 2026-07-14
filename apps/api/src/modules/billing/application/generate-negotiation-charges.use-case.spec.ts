import { NotFoundException } from '@nestjs/common';
import { GenerateNegotiationChargesUseCase } from './generate-negotiation-charges.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { CreatePixChargeUseCase } from './create-pix-charge.use-case';
import { CreateBoletoChargeUseCase } from './create-boleto-charge.use-case';
import { CreateCardChargeUseCase } from './create-card-charge.use-case';
import { PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';
import { AsaasTransientError } from '../../../infra/asaas/asaas-errors';

describe('GenerateNegotiationChargesUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let negotiationChargePlansRepository: Partial<NegotiationChargePlansRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let createPixChargeUseCase: Partial<CreatePixChargeUseCase>;
  let createBoletoChargeUseCase: Partial<CreateBoletoChargeUseCase>;
  let createCardChargeUseCase: Partial<CreateCardChargeUseCase>;
  let gateway: Partial<PaymentGatewayAdapter>;
  let useCase: GenerateNegotiationChargesUseCase;

  const negotiation = {
    id: 'neg-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Fulano', cpfCnpj: '123', email: 'a@b.com', phone: '119' },
  };

  beforeEach(() => {
    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    negotiationChargePlansRepository = {
      create: jest.fn().mockImplementation((data) => Promise.resolve({ id: 'plan-1', ...data, status: 'PENDING' })),
      updateStatus: jest.fn().mockImplementation((id, status) => Promise.resolve({ id, status })),
    };
    chargesRepository = { linkToPlan: jest.fn().mockResolvedValue(undefined) };
    paymentsRepository = { createWithCharges: jest.fn() };
    createPixChargeUseCase = { execute: jest.fn().mockResolvedValue({ id: 'charge-pix' }) };
    createBoletoChargeUseCase = { execute: jest.fn().mockResolvedValue({ id: 'charge-boleto' }) };
    createCardChargeUseCase = { execute: jest.fn().mockResolvedValue({ id: 'charge-card' }) };
    gateway = {
      createBoletoInstallmentCharges: jest.fn(),
      createCardInstallmentCharges: jest.fn(),
    };

    useCase = new GenerateNegotiationChargesUseCase(
      negotiationsRepository as NegotiationsRepository,
      negotiationChargePlansRepository as NegotiationChargePlansRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
      createPixChargeUseCase as CreatePixChargeUseCase,
      createBoletoChargeUseCase as CreateBoletoChargeUseCase,
      createCardChargeUseCase as CreateCardChargeUseCase,
      gateway as PaymentGatewayAdapter,
    );
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('neg-1', [])).rejects.toThrow(NotFoundException);
  });

  it('PIX sempre gera cobrança única, mesmo com installments > 1, e vincula ao plano', async () => {
    const result = await useCase.execute('neg-1', [
      { method: 'PIX', totalValue: 500, installments: 3, firstDueDate: '2026-08-01' },
    ]);

    expect(createPixChargeUseCase.execute).toHaveBeenCalledWith({ negotiationId: 'neg-1', amount: 500, dueDate: '2026-08-01' });
    expect(chargesRepository.linkToPlan).toHaveBeenCalledWith('charge-pix', 'plan-1');
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'GENERATED');
    expect(result[0].charges).toEqual([{ id: 'charge-pix' }]);
  });

  it('boleto/cartão com installments <= 1 delega ao use-case existente (cobrança única)', async () => {
    const result = await useCase.execute('neg-1', [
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

    const result = await useCase.execute('neg-1', [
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
    const result = await useCase.execute('neg-1', [
      { method: 'DEBIT_CARD', totalValue: 100, installments: 1, firstDueDate: '2026-08-01' },
    ]);

    expect(createPixChargeUseCase.execute).not.toHaveBeenCalled();
    expect(createBoletoChargeUseCase.execute).not.toHaveBeenCalled();
    expect(createCardChargeUseCase.execute).not.toHaveBeenCalled();
    expect(negotiationChargePlansRepository.updateStatus).toHaveBeenCalledWith('plan-1', 'SKIPPED');
    expect(result[0].charges).toEqual([]);
  });

  it('marca o plano como FAILED quando o gateway falha, mas continua processando os próximos itens', async () => {
    (createBoletoChargeUseCase.execute as jest.Mock).mockRejectedValue(new AsaasTransientError(500, {}));

    const result = await useCase.execute('neg-1', [
      { method: 'BOLETO', totalValue: 1000, installments: 1, firstDueDate: '2026-08-01' },
      { method: 'PIX', totalValue: 200, installments: 1, firstDueDate: '2026-08-01' },
    ]);

    expect(result[0].plan.status).toBe('FAILED');
    expect(result[0].charges).toEqual([]);
    expect(createPixChargeUseCase.execute).toHaveBeenCalled();
    expect(result[1].charges).toEqual([{ id: 'charge-pix' }]);
  });
});
