import { ReleaseDeferredBoletosService } from './release-deferred-boletos.service';
import { RenegotiationEventsService } from '../../../shared/events/renegotiation-events.service';

describe('ReleaseDeferredBoletosService', () => {
  const customer = { id: 'cust-1', name: 'Fulano', cpfCnpj: '1', email: null, phone: null, blacklistedAt: null };
  const negotiation = { id: 'neg-1', customerId: 'cust-1', status: 'AGREED', termStatus: 'OK', customer };
  const date = new Date('2027-01-10');
  const entradaPaga = { id: 'p-entrada', isDownPayment: true, status: 'GENERATED', method: 'PIX', totalValue: 300, installments: 1, firstDueDate: date, charges: [{ id: 'c-e', status: 'CONFIRMED' }] };
  const boleto = (id: string, extra: Record<string, unknown> = {}) => ({
    id, isDownPayment: false, status: 'AWAITING_RELEASE', method: 'BOLETO', totalValue: 600, installments: 3, firstDueDate: date, charges: [], ...extra,
  });

  let negotiationsRepository: { findById: jest.Mock };
  let plansRepository: { findAllByNegotiationIdWithCharges: jest.Mock; claimAwaitingRelease: jest.Mock; findDownPaymentPlanByChargeId: jest.Mock };
  let generateCharges: { generateDeferredBoleto: jest.Mock };
  let events: RenegotiationEventsService;
  let receiptsRepository: { countValidatedByNegotiation: jest.Mock };
  let service: ReleaseDeferredBoletosService;

  beforeEach(() => {
    receiptsRepository = { countValidatedByNegotiation: jest.fn().mockResolvedValue(0) };
    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    plansRepository = {
      findAllByNegotiationIdWithCharges: jest.fn().mockResolvedValue([entradaPaga, boleto('p-1')]),
      claimAwaitingRelease: jest.fn().mockResolvedValue(true),
      findDownPaymentPlanByChargeId: jest.fn().mockResolvedValue(null),
    };
    generateCharges = { generateDeferredBoleto: jest.fn().mockImplementation((_n, plan) => Promise.resolve({ plan: { id: plan.id, status: 'GENERATED' }, charges: [{ id: 'x' }] })) };
    events = new RenegotiationEventsService();
    service = new ReleaseDeferredBoletosService(
      negotiationsRepository as any,
      plansRepository as any,
      generateCharges as any,
      events,
      receiptsRepository as any,
    );
  });

  it('entrada paga por fora (cobrança pendente) com comprovante validado: libera', async () => {
    plansRepository.findAllByNegotiationIdWithCharges.mockResolvedValue([
      { ...entradaPaga, charges: [{ id: 'c-e', status: 'PENDING' }] },
      boleto('p-1'),
    ]);
    receiptsRepository.countValidatedByNegotiation.mockResolvedValue(1);

    const { blocker } = await service.release('neg-1');

    expect(blocker).toBeNull();
    expect(generateCharges.generateDeferredBoleto).toHaveBeenCalled();
  });

  it('entrada paga + termo OK: gera os boletos guardados', async () => {
    const { blocker, results } = await service.release('neg-1');

    expect(blocker).toBeNull();
    expect(plansRepository.claimAwaitingRelease).toHaveBeenCalledWith('p-1');
    expect(generateCharges.generateDeferredBoleto).toHaveBeenCalledWith(negotiation, expect.objectContaining({ id: 'p-1' }), 0);
    expect(results).toHaveLength(1);
  });

  it('termo pendente: não gera e diz o motivo', async () => {
    negotiationsRepository.findById.mockResolvedValue({ ...negotiation, termStatus: 'PENDING' });

    const { blocker } = await service.release('neg-1');

    expect(blocker).toMatch(/termo/);
    expect(plansRepository.claimAwaitingRelease).not.toHaveBeenCalled();
  });

  it('quitação com desconto retida antes da correção: libera sem termo', async () => {
    negotiationsRepository.findById.mockResolvedValue({
      ...negotiation, termStatus: 'PENDING', plannedInstallments: 1, originalAmount: 1000, proposedAmount: 600, discountAmount: 400,
    });
    plansRepository.findAllByNegotiationIdWithCharges.mockResolvedValue([boleto('p-q', { installments: 1 })]);

    const { blocker } = await service.release('neg-1');

    expect(blocker).toBeNull();
    expect(plansRepository.claimAwaitingRelease).toHaveBeenCalledWith('p-q');
  });

  it('entrada não paga: não gera', async () => {
    plansRepository.findAllByNegotiationIdWithCharges.mockResolvedValue([
      { ...entradaPaga, charges: [{ id: 'c-e', status: 'PENDING' }] },
      boleto('p-1'),
    ]);

    const { blocker } = await service.release('neg-1');

    expect(blocker).toMatch(/entrada/);
    expect(generateCharges.generateDeferredBoleto).not.toHaveBeenCalled();
  });

  it('desconto aguardando aprovação ou aluno na blacklist também barram', async () => {
    negotiationsRepository.findById.mockResolvedValue({ ...negotiation, discountApprovalStatus: 'PENDING' });
    expect((await service.release('neg-1')).blocker).toMatch(/aprovação/);

    negotiationsRepository.findById.mockResolvedValue({ ...negotiation, customer: { ...customer, blacklistedAt: new Date() } });
    expect((await service.release('neg-1')).blocker).toBeTruthy();
    expect(generateCharges.generateDeferredBoleto).not.toHaveBeenCalled();
  });

  it('plano já pego por outra liberação simultânea não é gerado duas vezes', async () => {
    plansRepository.claimAwaitingRelease.mockResolvedValue(false);

    const { results } = await service.release('neg-1');

    expect(results).toEqual([]);
    expect(generateCharges.generateDeferredBoleto).not.toHaveBeenCalled();
  });

  it('boletos idênticos recebem o índice de repetição na ordem de criação', async () => {
    plansRepository.findAllByNegotiationIdWithCharges.mockResolvedValue([entradaPaga, boleto('p-1'), boleto('p-2')]);

    await service.release('neg-1');

    expect(generateCharges.generateDeferredBoleto).toHaveBeenNthCalledWith(1, negotiation, expect.objectContaining({ id: 'p-1' }), 0);
    expect(generateCharges.generateDeferredBoleto).toHaveBeenNthCalledWith(2, negotiation, expect.objectContaining({ id: 'p-2' }), 1);
  });

  it('sem boleto aguardando: nada a fazer', async () => {
    plansRepository.findAllByNegotiationIdWithCharges.mockResolvedValue([entradaPaga]);

    const { blocker, results } = await service.release('neg-1');

    expect(blocker).toMatch(/não tem boletos futuros/);
    expect(results).toEqual([]);
  });

  describe('disparo automático', () => {
    const flush = () => new Promise((resolve) => setImmediate(resolve));

    beforeEach(() => service.onModuleInit());

    it('termo marcado OK libera', async () => {
      events.emitTermConfirmed('neg-1');
      await flush();

      expect(generateCharges.generateDeferredBoleto).toHaveBeenCalled();
    });

    it('confirmação da cobrança de entrada libera', async () => {
      plansRepository.findDownPaymentPlanByChargeId.mockResolvedValue({ id: 'p-entrada', negotiationId: 'neg-1' });

      events.emitChargeConfirmed('c-e');
      await flush();

      expect(negotiationsRepository.findById).toHaveBeenCalledWith('neg-1');
      expect(generateCharges.generateDeferredBoleto).toHaveBeenCalled();
    });

    it('comprovante da negociação validado libera', async () => {
      events.emitReceiptValidated('neg-1');
      await flush();

      expect(generateCharges.generateDeferredBoleto).toHaveBeenCalled();
    });

    it('confirmação de cobrança que não é entrada não faz nada', async () => {
      events.emitChargeConfirmed('c-boleto');
      await flush();

      expect(negotiationsRepository.findById).not.toHaveBeenCalled();
    });
  });
});
