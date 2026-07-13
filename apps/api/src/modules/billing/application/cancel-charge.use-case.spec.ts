import { ConflictException, NotFoundException } from '@nestjs/common';
import { CancelChargeUseCase } from './cancel-charge.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';

describe('CancelChargeUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let gateway: Partial<PaymentGatewayAdapter>;
  let useCase: CancelChargeUseCase;

  beforeEach(() => {
    chargesRepository = {
      findById: jest.fn(),
      cancel: jest.fn().mockResolvedValue({ id: 'charge-1', status: 'CANCELLED' }),
    };
    gateway = { cancelCharge: jest.fn().mockResolvedValue(undefined) };
    useCase = new CancelChargeUseCase(
      chargesRepository as ChargesRepository,
      gateway as PaymentGatewayAdapter,
    );
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1')).rejects.toThrow(NotFoundException);
    expect(chargesRepository.cancel).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando a cobrança já está CONFIRMED', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', status: 'CONFIRMED' });

    await expect(useCase.execute('charge-1')).rejects.toThrow(ConflictException);
    expect(chargesRepository.cancel).not.toHaveBeenCalled();
  });

  it('cancela a cobrança quando ela está PENDING e não é do gateway Asaas', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', status: 'PENDING', gateway: 'MANUAL' });

    const result = await useCase.execute('charge-1');

    expect(gateway.cancelCharge).not.toHaveBeenCalled();
    expect(chargesRepository.cancel).toHaveBeenCalledWith('charge-1');
    expect(result).toEqual({ id: 'charge-1', status: 'CANCELLED' });
  });

  it('cancela na Asaas antes de cancelar localmente quando gateway=ASAAS e há externalChargeId', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'ASAAS',
      externalChargeId: 'pay_1',
    });

    await useCase.execute('charge-1');

    expect(gateway.cancelCharge).toHaveBeenCalledWith('pay_1');
    expect(chargesRepository.cancel).toHaveBeenCalledWith('charge-1');
  });

  it('não cancela localmente se a Asaas rejeitar o cancelamento', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      status: 'PENDING',
      gateway: 'ASAAS',
      externalChargeId: 'pay_1',
    });
    (gateway.cancelCharge as jest.Mock).mockRejectedValue(new Error('falhou'));

    await expect(useCase.execute('charge-1')).rejects.toThrow();
    expect(chargesRepository.cancel).not.toHaveBeenCalled();
  });
});
