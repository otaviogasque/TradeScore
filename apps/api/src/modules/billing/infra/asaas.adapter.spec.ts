import { AsaasAdapter } from './asaas.adapter';
import { AsaasHttpClient } from '../../../infra/asaas/asaas-http.client';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { GatewayChargeInput } from '../domain/payment-gateway.adapter';

describe('AsaasAdapter', () => {
  let http: { request: jest.Mock };
  let customersRepository: { findById: jest.Mock; update: jest.Mock };
  let adapter: AsaasAdapter;

  const baseInput: GatewayChargeInput = {
    customer: { id: 'cust-1', name: 'Fulano', cpfCnpj: '123', email: 'a@b.com', phone: '11999999999' },
    amount: 100,
    dueDate: '2026-08-01',
    externalReference: 'key-1',
    description: 'Cobrança teste',
  };

  beforeEach(() => {
    http = { request: jest.fn() };
    customersRepository = { findById: jest.fn(), update: jest.fn() };
    adapter = new AsaasAdapter(
      http as unknown as AsaasHttpClient,
      customersRepository as unknown as CustomersRepository,
    );
  });

  describe('ensureGatewayCustomerId (via createPixCharge)', () => {
    it('reaproveita gatewayCustomerId existente sem criar cliente na Asaas', async () => {
      customersRepository.findById.mockResolvedValue({ id: 'cust-1', gatewayCustomerId: 'cus_existing' });
      http.request
        .mockResolvedValueOnce({ id: 'pay_1', status: 'PENDING' })
        .mockResolvedValueOnce({ payload: 'copia-cola', encodedImage: 'base64img' });

      await adapter.createPixCharge(baseInput);

      expect(http.request).toHaveBeenCalledWith('POST', '/payments', expect.objectContaining({ customer: 'cus_existing' }));
      expect(customersRepository.update).not.toHaveBeenCalled();
    });

    it('cria cliente na Asaas e persiste gatewayCustomerId quando ainda não existe', async () => {
      customersRepository.findById.mockResolvedValue({
        id: 'cust-1',
        gatewayCustomerId: null,
        name: 'Fulano',
        cpfCnpj: '123',
        email: 'a@b.com',
        phone: '11999999999',
      });
      http.request
        .mockResolvedValueOnce({ id: 'cus_new' })
        .mockResolvedValueOnce({ id: 'pay_1', status: 'PENDING' })
        .mockResolvedValueOnce({ payload: 'copia-cola', encodedImage: 'base64img' });

      await adapter.createPixCharge(baseInput);

      expect(http.request).toHaveBeenNthCalledWith(1, 'POST', '/customers', expect.objectContaining({ name: 'Fulano' }));
      expect(customersRepository.update).toHaveBeenCalledWith('cust-1', { gatewayCustomerId: 'cus_new' });
    });
  });

  describe('createPixCharge', () => {
    it('mapeia pixCopyPaste/pixQrCode a partir do payload da Asaas', async () => {
      customersRepository.findById.mockResolvedValue({ id: 'cust-1', gatewayCustomerId: 'cus_1' });
      http.request
        .mockResolvedValueOnce({ id: 'pay_1', status: 'PENDING' })
        .mockResolvedValueOnce({ payload: 'copia-cola', encodedImage: 'base64img' });

      const result = await adapter.createPixCharge(baseInput);

      expect(result).toMatchObject({
        externalChargeId: 'pay_1',
        status: 'PENDING',
        pixCopyPaste: 'copia-cola',
        pixQrCode: 'base64img',
      });
    });
  });

  describe('createBoletoCharge', () => {
    it('mapeia bankSlipUrl para boletoUrl e identificationField para metadata (linha digitável)', async () => {
      customersRepository.findById.mockResolvedValue({ id: 'cust-1', gatewayCustomerId: 'cus_1' });
      http.request
        .mockResolvedValueOnce({ id: 'pay_2', status: 'PENDING', bankSlipUrl: 'https://boleto' })
        .mockResolvedValueOnce({ identificationField: '34191.09008 01234.560007 91020.150008 1 88880000099999' });

      const result = await adapter.createBoletoCharge(baseInput);

      expect(http.request).toHaveBeenCalledWith('GET', '/payments/pay_2/identificationField');
      expect(result).toMatchObject({
        externalChargeId: 'pay_2',
        status: 'PENDING',
        boletoUrl: 'https://boleto',
        metadata: { identificationField: '34191.09008 01234.560007 91020.150008 1 88880000099999' },
      });
    });
  });

  describe('createCardCharge', () => {
    it('mapeia invoiceUrl para checkoutUrl', async () => {
      customersRepository.findById.mockResolvedValue({ id: 'cust-1', gatewayCustomerId: 'cus_1' });
      http.request.mockResolvedValueOnce({ id: 'pay_3', status: 'PENDING', invoiceUrl: 'https://checkout' });

      const result = await adapter.createCardCharge(baseInput);

      expect(result).toMatchObject({ externalChargeId: 'pay_3', status: 'PENDING', checkoutUrl: 'https://checkout' });
    });
  });

  describe('cancelCharge', () => {
    it('chama DELETE /payments/{id}', async () => {
      http.request.mockResolvedValueOnce(undefined);

      await adapter.cancelCharge('pay_1');

      expect(http.request).toHaveBeenCalledWith('DELETE', '/payments/pay_1');
    });
  });

  describe('consultCharge', () => {
    it('consulta e mapeia o status da Asaas', async () => {
      http.request.mockResolvedValueOnce({ id: 'pay_1', status: 'RECEIVED' });

      const result = await adapter.consultCharge('pay_1');

      expect(result.status).toBe('CONFIRMED');
      expect(http.request).toHaveBeenCalledWith('GET', '/payments/pay_1');
    });
  });
});
