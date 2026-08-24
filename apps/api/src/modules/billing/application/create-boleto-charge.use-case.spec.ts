import { NotFoundException } from '@nestjs/common';
import { CreateBoletoChargeUseCase } from './create-boleto-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';

describe('CreateBoletoChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let gateway: Partial<PaymentGatewayAdapter>;
  let useCase: CreateBoletoChargeUseCase;

  const negotiation = {
    id: 'neg-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Fulano', cpfCnpj: '123', email: 'a@b.com', phone: '119' },
  };
  const dto = { negotiationId: 'neg-1', amount: 100, dueDate: '2026-08-01' };

  beforeEach(() => {
    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    chargesRepository = { findActiveByIdempotencyKey: jest.fn().mockResolvedValue(null) };
    paymentsRepository = {
      createWithCharge: jest.fn().mockResolvedValue({
        payment: { id: 'payment-1' },
        charge: { id: 'charge-1', status: 'PENDING' },
      }),
    };
    gateway = {
      createBoletoCharge: jest.fn().mockResolvedValue({
        externalChargeId: 'pay_2',
        status: 'PENDING',
        boletoUrl: 'https://boleto',
        raw: {},
      }),
    };
    useCase = new CreateBoletoChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
      gateway as PaymentGatewayAdapter,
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

  it('retorna a cobrança ativa existente sem chamar a Asaas', async () => {
    (chargesRepository.findActiveByIdempotencyKey as jest.Mock).mockResolvedValue({ id: 'charge-existing' });

    const result = await useCase.execute(dto);

    expect(result).toEqual({ id: 'charge-existing' });
    expect(gateway.createBoletoCharge).not.toHaveBeenCalled();
  });

  it('cria a cobrança na Asaas e persiste com boletoUrl mapeado', async () => {
    const result = await useCase.execute(dto);

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        charge: expect.objectContaining({ method: 'BOLETO', boletoUrl: 'https://boleto' }),
        chargeEvents: ['CHARGE_CREATED', 'BOLETO_GENERATED'],
      }),
    );
    expect(result).toEqual({ id: 'charge-1', status: 'PENDING' });
  });

  it('mescla a linha digitável (metadata do adapter) com a description do dto no metadata da charge', async () => {
    (gateway.createBoletoCharge as jest.Mock).mockResolvedValue({
      externalChargeId: 'pay_2',
      status: 'PENDING',
      boletoUrl: 'https://boleto',
      metadata: { identificationField: '34191.09008 01234.560007' },
      raw: {},
    });

    await useCase.execute({ ...dto, description: 'Entrada da negociação' });

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        charge: expect.objectContaining({
          metadata: { identificationField: '34191.09008 01234.560007', description: 'Entrada da negociação' },
        }),
      }),
    );
  });
});
