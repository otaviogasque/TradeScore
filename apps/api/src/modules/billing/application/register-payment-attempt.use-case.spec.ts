import { ConflictException, NotFoundException } from '@nestjs/common';
import { RegisterPaymentAttemptUseCase } from './register-payment-attempt.use-case';
import { ChargesRepository } from '../infra/charges.repository';

describe('RegisterPaymentAttemptUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let useCase: RegisterPaymentAttemptUseCase;

  beforeEach(() => {
    chargesRepository = {
      findById: jest.fn(),
      registerAttempt: jest.fn().mockResolvedValue({ charge: { id: 'charge-1', status: 'CONFIRMED' }, attempt: { id: 'attempt-1' } }),
    };
    useCase = new RegisterPaymentAttemptUseCase(chargesRepository as ChargesRepository);
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1', { status: 'SUCCEEDED' } as any)).rejects.toThrow(NotFoundException);
    expect(chargesRepository.registerAttempt).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando a cobrança já está em estado terminal', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', status: 'CONFIRMED' });

    await expect(useCase.execute('charge-1', { status: 'SUCCEEDED' } as any)).rejects.toThrow(ConflictException);
    expect(chargesRepository.registerAttempt).not.toHaveBeenCalled();
  });

  it('registra a tentativa quando a cobrança ainda está PENDING', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', status: 'PENDING' });

    const result = await useCase.execute('charge-1', {
      status: 'SUCCEEDED',
      errorCode: undefined,
      errorMessage: undefined,
      gatewayPayload: { foo: 'bar' },
    } as any);

    expect(chargesRepository.registerAttempt).toHaveBeenCalledWith('charge-1', {
      attemptStatus: 'SUCCEEDED',
      errorCode: undefined,
      errorMessage: undefined,
      gatewayPayload: { foo: 'bar' },
    });
    expect(result).toEqual({ charge: { id: 'charge-1', status: 'CONFIRMED' }, attempt: { id: 'attempt-1' } });
  });

  it('bloqueia confirmar (SUCCEEDED) uma cobrança gateway=MANUAL por este endpoint', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', status: 'PENDING', gateway: 'MANUAL' });

    await expect(useCase.execute('charge-1', { status: 'SUCCEEDED' } as any)).rejects.toThrow(ConflictException);
    expect(chargesRepository.registerAttempt).not.toHaveBeenCalled();
  });

  it('permite registrar tentativa não-SUCCEEDED (ex.: ERROR) numa cobrança gateway=MANUAL', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1', status: 'PENDING', gateway: 'MANUAL' });

    await useCase.execute('charge-1', { status: 'ERROR' } as any);

    expect(chargesRepository.registerAttempt).toHaveBeenCalled();
  });
});
