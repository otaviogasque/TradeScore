import { ConflictException, NotFoundException } from '@nestjs/common';
import { RefreshChargeStatusUseCase } from './refresh-charge-status.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';
import { AsaasPermanentError } from '../../../infra/asaas/asaas-errors';

describe('RefreshChargeStatusUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let gateway: Partial<PaymentGatewayAdapter>;
  let useCase: RefreshChargeStatusUseCase;

  beforeEach(() => {
    chargesRepository = {
      findById: jest.fn(),
      applyStatusFromGateway: jest.fn().mockResolvedValue({ id: 'charge-1', status: 'CONFIRMED' }),
    };
    gateway = {
      consultCharge: jest.fn().mockResolvedValue({ status: 'CONFIRMED', raw: { id: 'pay_1' } }),
    };
    useCase = new RefreshChargeStatusUseCase(
      chargesRepository as ChargesRepository,
      gateway as PaymentGatewayAdapter,
    );
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1')).rejects.toThrow(NotFoundException);
    expect(gateway.consultCharge).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando a cobrança não tem externalChargeId', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', externalChargeId: null });

    await expect(useCase.execute('charge-1')).rejects.toThrow(ConflictException);
    expect(gateway.consultCharge).not.toHaveBeenCalled();
  });

  it('consulta a Asaas e aplica o status retornado', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', externalChargeId: 'pay_1' });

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
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', externalChargeId: 'pay_1' });
    (gateway.consultCharge as jest.Mock).mockRejectedValue(new AsaasPermanentError(400, {}));

    await expect(useCase.execute('charge-1')).rejects.toThrow();
    expect(chargesRepository.applyStatusFromGateway).not.toHaveBeenCalled();
  });
});
