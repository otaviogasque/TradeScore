import { NegotiationAdvanceService } from './negotiation-advance.service';

const hoje = new Date('2026-11-13T12:00:00Z');

// Boleto 6x de R$ 500 (Payment de R$ 3000): 2 pagas, 4 pendentes (fev..mai/2027).
const boleto = { id: 'pay-boleto', totalAmount: 3000, currency: 'BRL', totalAmountBrl: null };
const parcela = (id: string, due: string, status = 'PENDING', metadata: unknown = null) => ({
  id,
  paymentId: 'pay-boleto',
  status,
  method: 'BOLETO',
  gateway: 'ASAAS',
  amount: 500,
  dueDate: new Date(due),
  createdAt: new Date('2026-10-01'),
  metadata,
  payment: boleto,
  chargePlan: { isDownPayment: false },
});
const cobrancas = () => [
  parcela('c1', '2026-11-01', 'CONFIRMED', { recoveredBrl: 500 }),
  parcela('c2', '2026-12-01', 'CONFIRMED', { recoveredBrl: 500 }),
  parcela('c3', '2027-02-01'),
  parcela('c4', '2027-03-01'),
  parcela('c5', '2027-04-01'),
  parcela('c6', '2027-05-01'),
];

describe('NegotiationAdvanceService', () => {
  let negotiationsRepository: { findById: jest.Mock };
  let chargesRepository: { findAllByNegotiationIdWithPayment: jest.Mock; findById: jest.Mock };
  let createPix: { execute: jest.Mock };
  let createBoleto: { execute: jest.Mock };
  let gateway: { cancelCharge: jest.Mock };
  let cielo: { cancelCharge: jest.Mock };
  let events: { onChargeConfirmed: jest.Mock };
  let service: NegotiationAdvanceService;

  beforeEach(() => {
    negotiationsRepository = {
      findById: jest.fn().mockResolvedValue({ id: 'neg-1', status: 'IN_PROGRESS', remainingBalance: 2000 }),
    };
    chargesRepository = {
      findAllByNegotiationIdWithPayment: jest.fn().mockResolvedValue(cobrancas()),
      findById: jest.fn(),
    };
    createPix = { execute: jest.fn().mockResolvedValue({ id: 'adv-1' }) };
    createBoleto = { execute: jest.fn().mockResolvedValue({ id: 'adv-1' }) };
    gateway = { cancelCharge: jest.fn().mockResolvedValue(undefined) };
    cielo = { cancelCharge: jest.fn().mockResolvedValue(undefined) };
    events = { onChargeConfirmed: jest.fn() };
    service = new NegotiationAdvanceService(
      negotiationsRepository as any,
      chargesRepository as any,
      createPix as any,
      createBoleto as any,
      gateway as any,
      cielo as any,
      events as any,
    );
  });

  describe('preview', () => {
    it('lista as N últimas parcelas, valor de face, 5% de desconto e valor a pagar', async () => {
      const result = await service.preview('neg-1', 2, hoje);

      expect(result.maxInstallments).toBe(4);
      expect(result.charges.map((c) => c.id)).toEqual(['c5', 'c6']);
      expect(result.quote).toEqual({ faceValueBrl: 1000, discountPercent: 5, discountBrl: 50, amountBrl: 950 });
      expect(result.pendingAdvance).toBeNull();
      expect(result.remainingBalance).toBe(2000);
    });

    it('sem installments devolve só o máximo, sem cotação', async () => {
      const result = await service.preview('neg-1', undefined, hoje);
      expect(result.quote).toBeNull();
      expect(result.charges).toEqual([]);
    });

    it('não oferece parcelas de Payment confirmado antes da baixa por parcela (já abatido inteiro)', async () => {
      chargesRepository.findAllByNegotiationIdWithPayment.mockResolvedValue([
        parcela('c1', '2026-11-01', 'CONFIRMED'), // sem recoveredBrl
        parcela('c3', '2027-02-01'),
      ]);
      const result = await service.preview('neg-1', 1, hoje);
      expect(result.maxInstallments).toBe(0);
    });
  });

  describe('create', () => {
    it('gera um PIX com o valor com desconto, marcando as parcelas cobertas', async () => {
      await service.create('neg-1', { installments: 2, method: 'PIX', dueDate: '2026-11-20' }, hoje);

      expect(createPix.execute).toHaveBeenCalledWith(
        {
          negotiationId: 'neg-1',
          amount: 950,
          dueDate: '2026-11-20',
          description: 'Adiantamento de 2 parcela(s) com 5% de desconto',
        },
        {
          idempotencySuffix: expect.stringMatching(/^advance:[0-9a-f]{16}$/),
          extraMetadata: {
            advance: { chargeIds: ['c6', 'c5'], faceValueBrl: 1000, discountBrl: 50, discountPercent: 5 },
          },
        },
      );
      expect(createBoleto.execute).not.toHaveBeenCalled();
    });

    it('BOLETO usa o caso de uso de boleto', async () => {
      await service.create('neg-1', { installments: 1, method: 'BOLETO', dueDate: '2026-11-20' }, hoje);
      expect(createBoleto.execute).toHaveBeenCalled();
    });

    it('recusa quando já existe adiantamento aguardando pagamento', async () => {
      chargesRepository.findAllByNegotiationIdWithPayment.mockResolvedValue([
        ...cobrancas(),
        { ...parcela('adv-0', '2026-11-20'), paymentId: 'pay-adv', metadata: { advance: { chargeIds: ['c6'] } } },
      ]);
      await expect(
        service.create('neg-1', { installments: 1, method: 'PIX', dueDate: '2026-11-20' }, hoje),
      ).rejects.toThrow(/Já existe um adiantamento aguardando pagamento/);
    });

    it('recusa mais parcelas do que existem', async () => {
      await expect(
        service.create('neg-1', { installments: 5, method: 'PIX', dueDate: '2026-11-20' }, hoje),
      ).rejects.toThrow('Escolha de 1 a 4 parcela(s) para adiantar.');
    });

    it('recusa vencimento depois da primeira parcela adiantada', async () => {
      await expect(
        service.create('neg-1', { installments: 2, method: 'PIX', dueDate: '2027-04-01' }, hoje),
      ).rejects.toThrow(/antes da primeira parcela adiantada \(2027-04-01\)/);
    });

    it('recusa vencimento no passado', async () => {
      await expect(
        service.create('neg-1', { installments: 1, method: 'PIX', dueDate: '2026-11-01' }, hoje),
      ).rejects.toThrow('O vencimento do adiantamento não pode ser no passado.');
    });

    it('recusa negociação concluída', async () => {
      negotiationsRepository.findById.mockResolvedValue({ id: 'neg-1', status: 'COMPLETED' });
      await expect(
        service.create('neg-1', { installments: 1, method: 'PIX', dueDate: '2026-11-20' }, hoje),
      ).rejects.toThrow('Negociação concluída não recebe cobrança nova');
    });
  });

  describe('cancelamento no gateway depois da confirmação', () => {
    let onConfirmed: (chargeId: string) => Promise<unknown>;

    beforeEach(() => {
      service.onModuleInit();
      onConfirmed = events.onChargeConfirmed.mock.calls[0][0];
    });

    it('cancela no Asaas cada boleto coberto pelo adiantamento pago', async () => {
      chargesRepository.findById.mockImplementation((id: string) =>
        Promise.resolve(
          id === 'adv-1'
            ? { id, metadata: { advanceSettlement: { cancelledChargeIds: ['c5', 'c6'], amortizedBrl: 1000 } } }
            : { id, gateway: 'ASAAS', externalChargeId: `pay_${id}` },
        ),
      );

      await onConfirmed('adv-1');

      expect(gateway.cancelCharge).toHaveBeenCalledWith('pay_c5');
      expect(gateway.cancelCharge).toHaveBeenCalledWith('pay_c6');
    });

    it('falha no gateway não interrompe as demais', async () => {
      chargesRepository.findById.mockImplementation((id: string) =>
        Promise.resolve(
          id === 'adv-1'
            ? { id, metadata: { advanceSettlement: { cancelledChargeIds: ['c5', 'c6'], amortizedBrl: 1000 } } }
            : { id, gateway: 'ASAAS', externalChargeId: `pay_${id}` },
        ),
      );
      gateway.cancelCharge.mockRejectedValueOnce(new Error('timeout'));

      await expect(onConfirmed('adv-1')).resolves.toBeUndefined();
      expect(gateway.cancelCharge).toHaveBeenCalledTimes(2);
    });

    it('cobrança confirmada que não é adiantamento não faz nada', async () => {
      chargesRepository.findById.mockResolvedValue({ id: 'c3', metadata: { recoveredBrl: 500 } });
      await onConfirmed('c3');
      expect(gateway.cancelCharge).not.toHaveBeenCalled();
    });
  });
});
