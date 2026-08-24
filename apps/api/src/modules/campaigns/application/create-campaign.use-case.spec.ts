import { BadRequestException } from '@nestjs/common';
import { CreateCampaignUseCase } from './create-campaign.use-case';
import { CampaignsRepository } from '../infra/campaigns.repository';

const mockRepo: Partial<CampaignsRepository> = {
  create: jest.fn(),
};

describe('CreateCampaignUseCase', () => {
  let useCase: CreateCampaignUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new CreateCampaignUseCase(mockRepo as CampaignsRepository);
  });

  it('cria a campanha com isActive=true por padrão quando não informado', async () => {
    (mockRepo.create as jest.Mock).mockResolvedValue({
      id: 'camp-001',
      name: 'Black Friday',
      startDate: new Date('2026-11-01'),
      endDate: new Date('2026-11-30'),
      maxDiscountPercent: '30.00',
      isActive: true,
    });

    await useCase.execute({
      name: 'Black Friday',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      maxDiscountPercent: 30,
    } as any);

    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ isActive: true }));
  });

  it('lança BadRequestException quando endDate é anterior a startDate', async () => {
    await expect(
      useCase.execute({
        name: 'Campanha inválida',
        startDate: '2026-12-01',
        endDate: '2026-11-01',
        maxDiscountPercent: 10,
      } as any),
    ).rejects.toThrow(BadRequestException);
    expect(mockRepo.create).not.toHaveBeenCalled();
  });
});
