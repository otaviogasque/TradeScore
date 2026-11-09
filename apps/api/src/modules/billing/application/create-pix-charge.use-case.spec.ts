import { NotFoundException } from '@nestjs/common';
import { CreatePixChargeUseCase } from './create-pix-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';
import { AsaasTransientError } from '../../../infra/asaas/asaas-errors';

describe('CreatePixChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let gateway: Partial<PaymentGatewayAdapter>;
  let useCase: CreatePixChargeUseCase;

  const negotiation = {
    id: 'neg-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Fulano', cpfCnpj: '123', email: 'a@b.com', phone: '119' },
  };
  const dto = { negotiationId: 'neg-1', amount: 100, dueDate: '2026-08-01', description: 'teste' };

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
      createPixCharge: jest.fn().mockResolvedValue({
        externalChargeId: 'pay_1',
        status: 'PENDING',
        pixCopyPaste: 'copia-cola',
        pixQrCode: 'qr',
        raw: {},
      }),
    };
    useCase = new CreatePixChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
      gateway as PaymentGatewayAdapter,
    );
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute(dto)).rejects.toThrow(NotFoundException);
    expect(gateway.createPixCharge).not.toHaveBeenCalled();
  });

  // Esta rota (POST /charges/pix) não passa pelo CreateChargeUseCase — o bloqueio
  // precisa estar em cada caminho de gateway, senão a blacklist é contornável
  // chamando a API direto.
  it('recusa emitir cobrança para cliente na blacklist, sem chamar a Asaas', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      customer: { ...negotiation.customer, blacklistedAt: new Date('2026-08-01'), blacklistReason: 'falecimento' },
    });

    await expect(useCase.execute(dto as any)).rejects.toThrow(/blacklist/);
    expect(gateway.createPixCharge).not.toHaveBeenCalled();
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('recusa emitir cobrança com desconto pendente de aprovação, sem chamar a Asaas', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      discountApprovalStatus: 'PENDING',
    });

    await expect(useCase.execute(dto as any)).rejects.toThrow(/aguardando aprovação/);
    expect(gateway.createPixCharge).not.toHaveBeenCalled();
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('retorna a cobrança ativa existente sem chamar a Asaas (idempotência)', async () => {
    (chargesRepository.findActiveByIdempotencyKey as jest.Mock).mockResolvedValue({
      id: 'charge-existing',
      status: 'PENDING',
    });

    const result = await useCase.execute(dto);

    expect(result).toEqual({ id: 'charge-existing', status: 'PENDING' });
    expect(gateway.createPixCharge).not.toHaveBeenCalled();
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('cria a cobrança na Asaas e persiste quando não há cobrança ativa com a mesma chave', async () => {
    const result = await useCase.execute(dto);

    expect(gateway.createPixCharge).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 100, dueDate: '2026-08-01' }),
    );
    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        gateway: 'ASAAS',
        charge: expect.objectContaining({
          method: 'PIX',
          externalChargeId: 'pay_1',
          pixCopyPaste: 'copia-cola',
          metadata: { description: 'teste' },
        }),
        chargeEvents: ['CHARGE_CREATED', 'PIX_GENERATED'],
      }),
    );
    expect(result).toEqual({ id: 'charge-1', status: 'PENDING' });
  });

  it('cria uma nova cobrança normalmente quando a única existente com a chave já está CANCELLED/EXPIRED/FAILED', async () => {
    (chargesRepository.findActiveByIdempotencyKey as jest.Mock).mockResolvedValue(null);

    await useCase.execute(dto);

    expect(gateway.createPixCharge).toHaveBeenCalled();
    expect(paymentsRepository.createWithCharge).toHaveBeenCalled();
  });

  it('converte erro transitório da Asaas em exceção HTTP', async () => {
    (gateway.createPixCharge as jest.Mock).mockRejectedValue(new AsaasTransientError(500, {}));

    await expect(useCase.execute(dto)).rejects.toThrow();
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  describe('repeatIndex (mesmo PIX repetido na negociação)', () => {
    const keyOf = (call: number) =>
      (chargesRepository.findActiveByIdempotencyKey as jest.Mock).mock.calls[call][0];

    it('sem repeatIndex (ou 0) mantém a chave de sempre', async () => {
      await useCase.execute(dto);
      await useCase.execute(dto, { repeatIndex: 0 });
      expect(keyOf(0)).toEqual(keyOf(1));
    });

    it('repeatIndex 1 gera outra chave, então cria uma segunda cobrança', async () => {
      await useCase.execute(dto);
      await useCase.execute(dto, { repeatIndex: 1 });
      expect(keyOf(0)).not.toEqual(keyOf(1));
      expect(gateway.createPixCharge).toHaveBeenCalledTimes(2);
    });
  });
});
