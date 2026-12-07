import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { CreateNegotiationsUseCase } from './create-negotiations.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { FinancialTitlesRepository } from '../../financial-titles/infra/financial-titles.repository';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { CampaignsRepository } from '../../campaigns/infra/campaigns.repository';

const mockCustomer = { id: 'cst-001', name: 'João Silva' };

const mockCreatedNeg = {
  id: 'neg-001',
  customerId: 'cst-001',
  createdById: 'usr-001',
  status: 'PENDING',
  originalAmount: '1500.00',
  proposedAmount: '1200.00',
  discountAmount: null,
  discountPercent: null,
  plannedInstallments: 1,
  amountRecovered: null,
  remainingBalance: null,
  notes: null,
  createdBy: { id: 'usr-001', name: 'Vendedor' },
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockInstallments = [
  { id: 'inst-1', amount: 1000, status: 'PENDING', financialTitleId: 'title-1', financialTitle: { customerId: 'cst-001' } },
  { id: 'inst-2', amount: 500, status: 'OVERDUE', financialTitleId: 'title-1', financialTitle: { customerId: 'cst-001' } },
];

const mockRepo: Partial<NegotiationsRepository> = {
  createWithInstallments: jest.fn().mockResolvedValue(mockCreatedNeg),
  findActiveByCustomer: jest.fn().mockResolvedValue(null),
  findActiveNegotiationInstallmentIds: jest.fn().mockResolvedValue([]),
};

const mockCustomersRepo: Partial<CustomersRepository> = {
  findById: jest.fn().mockResolvedValue(mockCustomer),
};

const mockFinancialTitlesRepo: Partial<FinancialTitlesRepository> = {
  findInstallmentsByIds: jest.fn().mockResolvedValue(mockInstallments),
};

const mockSettingsRepo: Partial<SettingsRepository> = {
  findAll: jest.fn().mockResolvedValue([]),
};

const mockNotificationsService: Partial<NotificationsService> = {
  // Por padrão finge que existe 1 líder de Cobrança notificado — o teste de
  // fallback sobrescreve para 0.
  notifySectorLeads: jest.fn().mockResolvedValue(1),
  notifyManagers: jest.fn().mockResolvedValue(undefined),
};

const mockCampaignsRepo: Partial<CampaignsRepository> = {
  findById: jest.fn().mockResolvedValue(null),
};

// A notificação é fire-and-forget (não é await no use case) — flush de microtasks
// para o encadeamento .then(fallback) rodar antes das asserções.
const flushMicrotasks = () => new Promise((resolve) => setImmediate(resolve));

describe('CreateNegotiationsUseCase', () => {
  let useCase: CreateNegotiationsUseCase;

  const baseDto = {
    customerId: 'cst-001',
    installmentIds: ['inst-1', 'inst-2'],
    proposedAmount: 1200,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (mockCustomersRepo.findById as jest.Mock).mockResolvedValue(mockCustomer);
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue(mockInstallments);
    (mockRepo.findActiveNegotiationInstallmentIds as jest.Mock).mockResolvedValue([]);
    (mockRepo.findActiveByCustomer as jest.Mock).mockResolvedValue(null);
    (mockSettingsRepo.findAll as jest.Mock).mockResolvedValue([]);
    useCase = new CreateNegotiationsUseCase(
      mockRepo as NegotiationsRepository,
      mockCustomersRepo as CustomersRepository,
      mockFinancialTitlesRepo as FinancialTitlesRepository,
      mockSettingsRepo as SettingsRepository,
      mockNotificationsService as NotificationsService,
      mockCampaignsRepo as CampaignsRepository,
    );
  });

  it('cria negociação vinculando as parcelas selecionadas e retorna resposta mapeada', async () => {
    const result = await useCase.execute(baseDto as any, 'usr-001', 'ADMIN');

    expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'cst-001', createdById: 'usr-001', proposedAmount: 1200 }),
      [
        { id: 'inst-1', amount: 1000, financialTitleId: 'title-1' },
        { id: 'inst-2', amount: 500, financialTitleId: 'title-1' },
      ],
    );
    expect(result.status).toBe('pendente');
    expect(result.proposedAmount).toBe(1200);
  });

  it('recusa registrar negociação para cliente na blacklist, antes de tocar nas parcelas', async () => {
    (mockCustomersRepo.findById as jest.Mock).mockResolvedValue({
      ...mockCustomer,
      blacklistedAt: new Date('2026-08-01'),
      blacklistReason: 'ação judicial em curso',
    });

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN'))
      .rejects.toThrow(/blacklist/);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
    // A guarda vem antes de resolver as parcelas — nada de trabalho à toa nem de
    // erro sobre parcela quando o problema real é o cliente estar bloqueado.
    expect(mockFinancialTitlesRepo.findInstallmentsByIds).not.toHaveBeenCalled();
  });

  // VULN-007: este teste afirmava o contrário — que o status enviado era gravado.
  // O DTO já recusa tudo que não é `pendente`; o caso de uso não lê o campo, para
  // não depender só da validação de borda.
  // Dívida de plataforma (05/10/2026): a tela não oferece, e a API recusa.
  it.each(['Provi MaaS', 'tmb', 'Hotmart Recorrente'])('recusa negociar parcela cobrada pela plataforma (%s)', async (forma) => {
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue(
      mockInstallments.map((i) => ({ ...i, financialTitle: { ...i.financialTitle, paymentMethod: forma } })),
    );
    await expect(useCase.execute(baseDto as any, 'usr-001', 'OPERATOR')).rejects.toThrow(/não podem ser negociadas pela TradeStars/);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('forma de recebimento comum (boleto) segue negociável', async () => {
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue(
      mockInstallments.map((i) => ({ ...i, financialTitle: { ...i.financialTitle, paymentMethod: 'BOLETO BANCÁRIO' } })),
    );
    await useCase.execute(baseDto as any, 'usr-001', 'OPERATOR');
    expect(mockRepo.createWithInstallments).toHaveBeenCalled();
  });

  // VULN-006. Parcelas do teste somam R$ 1.500; o teto padrão é 15%.
  describe('desconto calculado no servidor (VULN-006)', () => {
    const gravado = () => (mockRepo.createWithInstallments as jest.Mock).mock.calls[0][0];

    it('PoC: discountPercent 90 com o valor cheio — grava 0%, não 90%, e não pede aprovação', async () => {
      await useCase.execute({ ...baseDto, proposedAmount: 1500, discountPercent: 90, discountAmount: 1350 } as any, 'usr-001', 'OPERATOR');

      expect(gravado()).toMatchObject({ discountPercent: 0, discountAmount: 0 });
      expect(gravado().discountApprovalStatus).toBeUndefined();
    });

    it('desconto real de 90% (R$ 150 sobre R$ 1.500) vai para aprovação, mesmo mandando discountPercent 0', async () => {
      await useCase.execute({ ...baseDto, proposedAmount: 150, discountPercent: 0, discountAmount: 0 } as any, 'usr-001', 'OPERATOR');

      expect(gravado()).toMatchObject({ discountPercent: 90, discountAmount: 1350, discountApprovalStatus: 'PENDING' });
    });

    it('dentro do teto (10%) não pede aprovação e grava o valor calculado', async () => {
      await useCase.execute({ ...baseDto, proposedAmount: 1350 } as any, 'usr-001', 'OPERATOR');

      expect(gravado()).toMatchObject({ discountPercent: 10, discountAmount: 150 });
      expect(gravado().discountApprovalStatus).toBeUndefined();
    });
  });

  it.each(['concluido', 'em_andamento', 'acordado'])('grava PENDING mesmo que chegue status "%s"', async (status) => {
    await useCase.execute({ ...baseDto, status } as any, 'usr-001', 'ADMIN');

    expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PENDING' }),
      expect.anything(),
    );
  });

  it('usa plannedInstallments=1 como padrão quando não informado', async () => {
    await useCase.execute(baseDto as any, 'usr-001', 'ADMIN');

    expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
      expect.objectContaining({ plannedInstallments: 1 }),
      expect.anything(),
    );
  });

  it('lança NotFoundException quando customerId não existe', async () => {
    (mockCustomersRepo.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(NotFoundException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando operador tenta negociar débito já em andamento com outro', async () => {
    (mockRepo.findActiveByCustomer as jest.Mock).mockResolvedValue({
      createdById: 'outro-usr',
      createdBy: { name: 'Maria' },
    });

    await expect(useCase.execute(baseDto as any, 'usr-001', 'OPERATOR')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando alguma parcela informada não existe', async () => {
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue([mockInstallments[0]]);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando alguma parcela pertence a outro cliente', async () => {
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue([
      mockInstallments[0],
      { ...mockInstallments[1], financialTitle: { customerId: 'outro-cliente' } },
    ]);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando alguma parcela não está PENDING/OVERDUE', async () => {
    (mockFinancialTitlesRepo.findInstallmentsByIds as jest.Mock).mockResolvedValue([
      mockInstallments[0],
      { ...mockInstallments[1], status: 'PAID' },
    ]);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  it('lança ConflictException quando alguma parcela já está coberta por outra negociação ativa', async () => {
    (mockRepo.findActiveNegotiationInstallmentIds as jest.Mock).mockResolvedValue(['inst-2']);

    await expect(useCase.execute(baseDto as any, 'usr-001', 'ADMIN')).rejects.toThrow(ConflictException);
    expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
  });

  describe('validação de valor proposto e parcelas', () => {
    it('lança BadRequestException quando proposedAmount excede o teto padrão de 120% do originalAmount', async () => {
      // originalAmount = 1500; 120% = 1800.
      await expect(
        useCase.execute({ ...baseDto, proposedAmount: 1800.01 } as any, 'usr-001', 'ADMIN'),
      ).rejects.toThrow('120%');
      expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
    });

    it('aceita acréscimo acima de 110% e até o teto padrão (caso da taxa do Asaas, 07/12/2026)', async () => {
      await useCase.execute({ ...baseDto, proposedAmount: 1800 } as any, 'usr-001', 'ADMIN');
      expect(mockRepo.createWithInstallments).toHaveBeenCalled();
    });

    it('usa o teto configurado em max_proposed_amount_percent', async () => {
      (mockSettingsRepo.findAll as jest.Mock).mockResolvedValue([{ key: 'max_proposed_amount_percent', value: '110' }]);
      await expect(
        useCase.execute({ ...baseDto, proposedAmount: 1700 } as any, 'usr-001', 'ADMIN'),
      ).rejects.toThrow('110%');
      expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
    });

    it('lança BadRequestException quando proposedAmount é zero ou negativo', async () => {
      await expect(
        useCase.execute({ ...baseDto, proposedAmount: 0 } as any, 'usr-001', 'ADMIN'),
      ).rejects.toThrow(BadRequestException);
      expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
    });

    it('lança BadRequestException quando plannedInstallments excede 60', async () => {
      await expect(
        useCase.execute({ ...baseDto, plannedInstallments: 61 } as any, 'usr-001', 'ADMIN'),
      ).rejects.toThrow(BadRequestException);
      expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
    });

    it('lança BadRequestException quando o valor por parcela fica abaixo de R$ 10,00', async () => {
      await expect(
        useCase.execute({ ...baseDto, proposedAmount: 100, plannedInstallments: 20 } as any, 'usr-001', 'ADMIN'),
      ).rejects.toThrow(BadRequestException);
      expect(mockRepo.createWithInstallments).not.toHaveBeenCalled();
    });
  });

  describe('aprovação de desconto acima do limite', () => {
    // originalAmount = 1000 + 500 = 1500; proposedAmount = 1200 => desconto de 20%.
    it('marca discountApprovalStatus=PENDING e notifica o líder do setor de Cobrança quando o desconto excede o teto padrão (15%)', async () => {
      await useCase.execute(baseDto as any, 'usr-001', 'ADMIN');
      await flushMicrotasks();

      expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
        expect.objectContaining({ discountApprovalStatus: 'PENDING' }),
        expect.anything(),
      );
      expect(mockNotificationsService.notifySectorLeads).toHaveBeenCalledWith(
        'WARNING',
        expect.any(String),
        expect.any(String),
        'Cobrança',
        '/negotiations',
      );
      // Havendo líder de Cobrança, não cai no fallback de gestores.
      expect(mockNotificationsService.notifyManagers).not.toHaveBeenCalled();
    });

    it('cai no fallback e notifica os gestores quando o setor de Cobrança não tem líder', async () => {
      (mockNotificationsService.notifySectorLeads as jest.Mock).mockResolvedValueOnce(0);

      await useCase.execute(baseDto as any, 'usr-001', 'ADMIN');
      await flushMicrotasks();

      expect(mockNotificationsService.notifySectorLeads).toHaveBeenCalledWith(
        'WARNING',
        expect.any(String),
        expect.any(String),
        'Cobrança',
        '/negotiations',
      );
      expect(mockNotificationsService.notifyManagers).toHaveBeenCalledWith(
        'WARNING',
        expect.any(String),
        expect.any(String),
        ['ADMIN', 'MANAGER', 'DEV'],
        '/negotiations',
      );
    });

    it('não marca aprovação nem notifica quando o desconto está dentro do teto configurado em Settings', async () => {
      (mockSettingsRepo.findAll as jest.Mock).mockResolvedValue([
        { key: 'max_discount_percent', value: '25' },
      ]);

      await useCase.execute(baseDto as any, 'usr-001', 'ADMIN');
      await flushMicrotasks();

      expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
        expect.objectContaining({ discountApprovalStatus: undefined }),
        expect.anything(),
      );
      expect(mockNotificationsService.notifySectorLeads).not.toHaveBeenCalled();
      expect(mockNotificationsService.notifyManagers).not.toHaveBeenCalled();
    });
  });

  describe('aprovação de parcelamento em 24x ou mais', () => {
    // Desconto de 20% dentro de um teto de 25%: só o parcelamento decide.
    beforeEach(() => {
      (mockSettingsRepo.findAll as jest.Mock).mockResolvedValue([{ key: 'max_discount_percent', value: '25' }]);
    });

    it('24x salva a negociação como PENDING e notifica a liderança de Cobrança', async () => {
      await useCase.execute({ ...baseDto, plannedInstallments: 24 } as any, 'usr-001', 'OPERATOR');
      await flushMicrotasks();

      expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
        expect.objectContaining({ discountApprovalStatus: 'PENDING', plannedInstallments: 24 }),
        expect.anything(),
      );
      expect(mockNotificationsService.notifySectorLeads).toHaveBeenCalledWith(
        'WARNING',
        'Negociação aguardando aprovação',
        expect.stringContaining('parcelamento em 24x'),
        'Cobrança',
        '/negotiations',
      );
    });

    it('23x não exige aprovação', async () => {
      await useCase.execute({ ...baseDto, plannedInstallments: 23 } as any, 'usr-001', 'OPERATOR');
      await flushMicrotasks();

      expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
        expect.objectContaining({ discountApprovalStatus: undefined }),
        expect.anything(),
      );
      expect(mockNotificationsService.notifySectorLeads).not.toHaveBeenCalled();
    });
  });

  describe('campanha com condição especial de desconto', () => {
    // originalAmount = 1500; proposedAmount = 1200 => desconto de 20%.
    const dtoWithCampaign = { ...baseDto, campaignId: 'camp-001' };

    it('usa o teto da campanha (mais permissivo) em vez do teto de Settings, ignorando Settings', async () => {
      (mockCampaignsRepo.findById as jest.Mock).mockResolvedValue({
        id: 'camp-001',
        maxDiscountPercent: '25.00',
        isActive: true,
        deletedAt: null,
        startDate: new Date(Date.now() - 86400000),
        endDate: new Date(Date.now() + 86400000),
      });

      await useCase.execute(dtoWithCampaign as any, 'usr-001', 'ADMIN');
      await flushMicrotasks();

      expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
        expect.objectContaining({ discountApprovalStatus: undefined, campaignId: 'camp-001' }),
        expect.anything(),
      );
      // As configurações são lidas mesmo com campanha (teto do valor proposto),
      // mas o teto de desconto que vale é o da campanha — conferido acima.
    });

    it('marca PENDING quando o desconto excede o teto da campanha (mais restritivo que o padrão)', async () => {
      (mockCampaignsRepo.findById as jest.Mock).mockResolvedValue({
        id: 'camp-001',
        maxDiscountPercent: '5.00',
        isActive: true,
        deletedAt: null,
        startDate: new Date(Date.now() - 86400000),
        endDate: new Date(Date.now() + 86400000),
      });

      await useCase.execute(dtoWithCampaign as any, 'usr-001', 'ADMIN');
      await flushMicrotasks();

      expect(mockRepo.createWithInstallments).toHaveBeenCalledWith(
        expect.objectContaining({ discountApprovalStatus: 'PENDING' }),
        expect.anything(),
      );
    });

    it('lança BadRequestException quando a campanha não existe', async () => {
      (mockCampaignsRepo.findById as jest.Mock).mockResolvedValue(null);

      await expect(useCase.execute(dtoWithCampaign as any, 'usr-001', 'ADMIN')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException quando a campanha já expirou', async () => {
      (mockCampaignsRepo.findById as jest.Mock).mockResolvedValue({
        id: 'camp-001',
        maxDiscountPercent: '25.00',
        isActive: true,
        deletedAt: null,
        startDate: new Date(Date.now() - 2 * 86400000),
        endDate: new Date(Date.now() - 86400000),
      });

      await expect(useCase.execute(dtoWithCampaign as any, 'usr-001', 'ADMIN')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException quando a campanha está desativada', async () => {
      (mockCampaignsRepo.findById as jest.Mock).mockResolvedValue({
        id: 'camp-001',
        maxDiscountPercent: '25.00',
        isActive: false,
        deletedAt: null,
        startDate: new Date(Date.now() - 86400000),
        endDate: new Date(Date.now() + 86400000),
      });

      await expect(useCase.execute(dtoWithCampaign as any, 'usr-001', 'ADMIN')).rejects.toThrow(BadRequestException);
    });
  });
});
