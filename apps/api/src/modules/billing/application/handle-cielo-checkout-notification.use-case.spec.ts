import { HandleCieloCheckoutNotificationUseCase } from './handle-cielo-checkout-notification.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloCheckoutAdapter } from '../infra/cielo-checkout.adapter';

const mockChargesRepo: Partial<ChargesRepository> = {
  findByExternalChargeId: jest.fn(),
  applyStatusFromGateway: jest.fn(),
};

const mockCieloCheckout: Partial<CieloCheckoutAdapter> = {
  getStatus: jest.fn(),
};

describe('HandleCieloCheckoutNotificationUseCase', () => {
  let useCase: HandleCieloCheckoutNotificationUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new HandleCieloCheckoutNotificationUseCase(
      mockChargesRepo as ChargesRepository,
      mockCieloCheckout as CieloCheckoutAdapter,
    );
  });

  it('ignora notificação sem order_number/MerchantOrderNumber', async () => {
    const result = await useCase.execute({});
    expect(result).toEqual({ handled: false });
    expect(mockChargesRepo.findByExternalChargeId).not.toHaveBeenCalled();
  });

  it('ignora quando nenhuma Charge corresponde ao order_number', async () => {
    (mockChargesRepo.findByExternalChargeId as jest.Mock).mockResolvedValue(null);

    const result = await useCase.execute({ order_number: 'abc123', checkout_cielo_order_number: 'xyz' });

    expect(result).toEqual({ handled: false });
    expect(mockCieloCheckout.getStatus).not.toHaveBeenCalled();
  });

  it('nunca confia no payment_status do corpo — sempre busca o status real antes de aplicar', async () => {
    (mockChargesRepo.findByExternalChargeId as jest.Mock).mockResolvedValue({ id: 'charge-1' });
    (mockCieloCheckout.getStatus as jest.Mock).mockResolvedValue('CONFIRMED');

    // O corpo diz "Denied" (payment_status forjado/desatualizado), mas o que importa
    // é o que getStatus() retorna de verdade.
    const forgedBody = { order_number: 'abc123', checkout_cielo_order_number: 'xyz', payment_status: 'Denied' } as any;
    const result = await useCase.execute(forgedBody);

    expect(mockCieloCheckout.getStatus).toHaveBeenCalledWith('xyz');
    expect(mockChargesRepo.applyStatusFromGateway).toHaveBeenCalledWith('charge-1', 'CONFIRMED', forgedBody);
    expect(result).toEqual({ handled: true, chargeId: 'charge-1' });
  });

  it('usa a Url da notificação JSON quando presente, em vez de checkout_cielo_order_number', async () => {
    (mockChargesRepo.findByExternalChargeId as jest.Mock).mockResolvedValue({ id: 'charge-2' });
    (mockCieloCheckout.getStatus as jest.Mock).mockResolvedValue('FAILED');

    await useCase.execute({ MerchantOrderNumber: 'abc123', Url: 'https://cielo/api/public/v1/orders/xyz' });

    expect(mockCieloCheckout.getStatus).toHaveBeenCalledWith('https://cielo/api/public/v1/orders/xyz');
  });

  it('ignora quando não há checkout_cielo_order_number nem Url pra confirmar o status', async () => {
    (mockChargesRepo.findByExternalChargeId as jest.Mock).mockResolvedValue({ id: 'charge-1' });

    const result = await useCase.execute({ order_number: 'abc123' });

    expect(result).toEqual({ handled: false });
    expect(mockCieloCheckout.getStatus).not.toHaveBeenCalled();
  });
});
