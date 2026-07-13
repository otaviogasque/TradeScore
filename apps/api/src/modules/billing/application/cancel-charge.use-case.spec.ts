import { ConflictException, NotFoundException } from '@nestjs/common';
import { CancelChargeUseCase } from './cancel-charge.use-case';
import { ChargesRepository } from '../infra/charges.repository';

describe('CancelChargeUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let useCase: CancelChargeUseCase;

  beforeEach(() => {
    chargesRepository = {
      findById: jest.fn(),
      cancel: jest.fn().mockResolvedValue({ id: 'charge-1', status: 'CANCELLED' }),
    };
    useCase = new CancelChargeUseCase(chargesRepository as ChargesRepository);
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

  it('cancela a cobrança quando ela está PENDING', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', status: 'PENDING' });

    const result = await useCase.execute('charge-1');

    expect(chargesRepository.cancel).toHaveBeenCalledWith('charge-1');
    expect(result).toEqual({ id: 'charge-1', status: 'CANCELLED' });
  });
});
