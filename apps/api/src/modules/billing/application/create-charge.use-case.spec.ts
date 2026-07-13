import { NotFoundException } from '@nestjs/common';
import { CreateChargeUseCase } from './create-charge.use-case';
import { PaymentsRepository } from '../infra/payments.repository';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { CreateChargeDto } from '../presentation/create-charge.dto';

describe('CreateChargeUseCase', () => {
  let paymentsRepository: Partial<PaymentsRepository>;
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let useCase: CreateChargeUseCase;

  const baseDto: CreateChargeDto = {
    negotiationId: 'negotiation-1',
    amount: 100,
    method: 'PIX',
    dueDate: '2026-08-01',
  } as CreateChargeDto;

  beforeEach(() => {
    paymentsRepository = {
      createWithCharge: jest.fn().mockResolvedValue({ payment: { id: 'payment-1' }, charge: { id: 'charge-1' } }),
    };
    negotiationsRepository = {
      findById: jest.fn().mockResolvedValue({ id: 'negotiation-1', customerId: 'customer-1' }),
    };

    useCase = new CreateChargeUseCase(
      paymentsRepository as PaymentsRepository,
      negotiationsRepository as NegotiationsRepository,
    );
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute(baseDto)).rejects.toThrow(NotFoundException);
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('cria o payment/charge com CHARGE_CREATED e PIX_GENERATED quando o método é PIX com dados de pix', async () => {
    await useCase.execute({ ...baseDto, pixCopyPaste: 'copia-e-cola' });

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        customerId: 'customer-1',
        negotiationId: 'negotiation-1',
        chargeEvents: ['CHARGE_CREATED', 'PIX_GENERATED'],
      }),
    );
  });

  it('cria apenas CHARGE_CREATED quando o método é PIX sem dados de pix ainda gerados', async () => {
    await useCase.execute(baseDto);

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({ chargeEvents: ['CHARGE_CREATED'] }),
    );
  });

  it('adiciona BOLETO_GENERATED quando o método é BOLETO com boletoUrl preenchido', async () => {
    await useCase.execute({ ...baseDto, method: 'BOLETO', boletoUrl: 'https://boleto' });

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({ chargeEvents: ['CHARGE_CREATED', 'BOLETO_GENERATED'] }),
    );
  });
});
