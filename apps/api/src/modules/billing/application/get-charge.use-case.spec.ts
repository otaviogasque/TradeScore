import { NotFoundException } from '@nestjs/common';
import { GetChargeUseCase } from './get-charge.use-case';
import { ChargesRepository } from '../infra/charges.repository';

describe('GetChargeUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let useCase: GetChargeUseCase;

  beforeEach(() => {
    chargesRepository = { findById: jest.fn() };
    useCase = new GetChargeUseCase(chargesRepository as ChargesRepository);
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1')).rejects.toThrow(NotFoundException);
  });

  it('retorna a cobrança quando ela existe', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', attempts: [] });

    const result = await useCase.execute('charge-1');

    expect(result).toEqual({ id: 'charge-1', attempts: [] });
  });

  it('nunca devolve o cardToken da Cielo (recorrência) na metadata', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      attempts: [],
      metadata: { totalCycles: 3, cardToken: 'token-abc' },
    });

    const result = await useCase.execute('charge-1');

    expect(result.metadata).toEqual({ totalCycles: 3 });
  });
});
