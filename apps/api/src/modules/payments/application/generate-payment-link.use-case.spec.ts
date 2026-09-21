import { GeneratePaymentLinkUseCase } from './generate-payment-link.use-case';
import { PaymentsRepository } from '../infra/payments.repository';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';

const negotiation = {
  id: 'neg-001',
  discountApprovalStatus: 'APPROVED',
  customer: { id: 'cus-001', nome: 'João Silva', blacklistedAt: null },
};

function makeUseCase() {
  const paymentsRepo: Partial<PaymentsRepository> = {
    create: jest.fn().mockImplementation((data) =>
      Promise.resolve({
        id: 'pay-001',
        ...data,
        amount: String(data.amount),
        link: data.url,
        paidAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    ),
  };
  const negotiationsRepo: Partial<NegotiationsRepository> = {
    findById: jest.fn().mockResolvedValue(negotiation),
  };
  return {
    useCase: new GeneratePaymentLinkUseCase(
      paymentsRepo as PaymentsRepository,
      negotiationsRepo as NegotiationsRepository,
    ),
    paymentsRepo,
    negotiationsRepo,
  };
}

const dto = { negotiationId: 'neg-001', valor: 1500 } as any;

describe('GeneratePaymentLinkUseCase — link interno', () => {
  const ORIGINAL = process.env.FRONTEND_URL;

  afterEach(() => {
    if (ORIGINAL === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = ORIGINAL;
  });

  // FRONTEND_URL é uma lista separada por vírgula (a mesma variável alimenta as
  // origens permitidas). Sem pegar só o primeiro item, o link saía com as três
  // URLs concatenadas e o cliente final recebia um endereço que não abre.
  it('usa só a primeira origem quando FRONTEND_URL é uma lista', async () => {
    process.env.FRONTEND_URL =
      'https://trade-score-web.vercel.app,http://localhost:3000,http://localhost:3002';
    const { useCase, paymentsRepo } = makeUseCase();

    await useCase.execute(dto, 'usr-001');

    expect(paymentsRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://trade-score-web.vercel.app/pay/neg-001',
      }),
    );
  });

  it('não deixa vírgula nem segunda URL no link gerado', async () => {
    process.env.FRONTEND_URL = 'https://a.example.com,https://b.example.com';
    const { useCase, paymentsRepo } = makeUseCase();

    await useCase.execute(dto, 'usr-001');

    const url = (paymentsRepo.create as jest.Mock).mock.calls[0][0].url as string;
    expect(url).not.toContain(',');
    expect(url).not.toContain('b.example.com');
    expect(() => new URL(url)).not.toThrow();
  });

  it('tolera espaço em volta da vírgula', async () => {
    process.env.FRONTEND_URL = ' https://a.example.com , https://b.example.com ';
    const { useCase, paymentsRepo } = makeUseCase();

    await useCase.execute(dto, 'usr-001');

    expect((paymentsRepo.create as jest.Mock).mock.calls[0][0].url).toBe(
      'https://a.example.com/pay/neg-001',
    );
  });

  it('não duplica a barra quando a origem termina em /', async () => {
    process.env.FRONTEND_URL = 'https://a.example.com/';
    const { useCase, paymentsRepo } = makeUseCase();

    await useCase.execute(dto, 'usr-001');

    expect((paymentsRepo.create as jest.Mock).mock.calls[0][0].url).toBe(
      'https://a.example.com/pay/neg-001',
    );
  });

  it('cai no localhost quando FRONTEND_URL não está definida', async () => {
    delete process.env.FRONTEND_URL;
    const { useCase, paymentsRepo } = makeUseCase();

    await useCase.execute(dto, 'usr-001');

    expect((paymentsRepo.create as jest.Mock).mock.calls[0][0].url).toBe(
      'http://localhost:3000/pay/neg-001',
    );
  });

  it('inclui a parcela como query quando informada', async () => {
    process.env.FRONTEND_URL = 'https://a.example.com';
    const { useCase, paymentsRepo } = makeUseCase();

    await useCase.execute({ ...dto, paymentPlanInstallmentId: 'ppi-009' }, 'usr-001');

    expect((paymentsRepo.create as jest.Mock).mock.calls[0][0].url).toBe(
      'https://a.example.com/pay/neg-001?installment=ppi-009',
    );
  });

  it('respeita a url explícita do dto, sem montar a interna', async () => {
    process.env.FRONTEND_URL = 'https://a.example.com,https://b.example.com';
    const { useCase, paymentsRepo } = makeUseCase();

    await useCase.execute({ ...dto, url: 'https://gateway.example.com/x' }, 'usr-001');

    expect((paymentsRepo.create as jest.Mock).mock.calls[0][0].url).toBe(
      'https://gateway.example.com/x',
    );
  });

  it('falha quando a negociação não existe', async () => {
    const { useCase, negotiationsRepo } = makeUseCase();
    (negotiationsRepo.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute(dto, 'usr-001')).rejects.toThrow(/não encontrada/);
  });
});
