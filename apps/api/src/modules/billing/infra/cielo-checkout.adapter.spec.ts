import { CieloCheckoutAdapter } from './cielo-checkout.adapter';
import { CieloCheckoutHttpClient } from '../../../infra/cielo/cielo-checkout-http.client';

const mockHttp: Partial<CieloCheckoutHttpClient> = {
  createOrder: jest.fn(),
  getOrderStatus: jest.fn(),
};

describe('CieloCheckoutAdapter', () => {
  let adapter: CieloCheckoutAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new CieloCheckoutAdapter(mockHttp as CieloCheckoutHttpClient);
  });

  describe('createOrder', () => {
    it('monta o Cart/Shipping/Customer e retorna a checkoutUrl', async () => {
      (mockHttp.createOrder as jest.Mock).mockResolvedValue({ checkoutUrl: 'https://cielo/x' });

      const result = await adapter.createOrder({
        orderNumber: 'abc123',
        amount: 150.5,
        customer: { name: 'Fulano', email: 'fulano@example.com' },
        description: 'Negociação #42',
      });

      expect(result).toEqual({ checkoutUrl: 'https://cielo/x' });
      expect(mockHttp.createOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          OrderNumber: 'abc123',
          Cart: expect.objectContaining({
            Items: [expect.objectContaining({ UnitPrice: 15050, Quantity: 1, Type: 'Service' })],
          }),
          Shipping: { Type: 'WithoutShipping' },
          Customer: expect.objectContaining({ FullName: 'Fulano', Email: 'fulano@example.com' }),
        }),
      );
    });

    it('usa "Pagamento" como nome do item quando não há descrição', async () => {
      (mockHttp.createOrder as jest.Mock).mockResolvedValue({ checkoutUrl: 'https://cielo/x' });

      await adapter.createOrder({ orderNumber: 'abc', amount: 10, customer: { name: 'F', email: null } });

      expect(mockHttp.createOrder).toHaveBeenCalledWith(
        expect.objectContaining({ Cart: expect.objectContaining({ Items: [expect.objectContaining({ Name: 'Pagamento' })] }) }),
      );
    });
  });

  describe('getStatus', () => {
    it('mapeia payment.status pra ChargeStatus', async () => {
      (mockHttp.getOrderStatus as jest.Mock).mockResolvedValue({ payment: { status: 'Paid' } });
      expect(await adapter.getStatus('order-1')).toBe('CONFIRMED');
    });

    it('mapeia Denied pra FAILED', async () => {
      (mockHttp.getOrderStatus as jest.Mock).mockResolvedValue({ payment: { status: 'Denied' } });
      expect(await adapter.getStatus('order-1')).toBe('FAILED');
    });
  });
});
