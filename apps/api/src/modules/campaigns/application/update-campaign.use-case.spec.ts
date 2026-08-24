import { BadRequestException, NotFoundException } from '@nestjs/common';
import { UpdateCampaignUseCase } from './update-campaign.use-case';
import { CampaignsRepository } from '../infra/campaigns.repository';

const existing = {
  id: 'camp-001',
  name: 'Black Friday',
  startDate: new Date('2026-11-01'),
  endDate: new Date('2026-11-30'),
  maxDiscountPercent: '30.00',
  isActive: true,
  deletedAt: null,
};

const mockRepo: Partial<CampaignsRepository> = {
  findById: jest.fn(),
  update: jest.fn(),
};

describe('UpdateCampaignUseCase', () => {
  let useCase: UpdateCampaignUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    (mockRepo.findById as jest.Mock).mockResolvedValue(existing);
    useCase = new UpdateCampaignUseCase(mockRepo as CampaignsRepository);
  });

  it('lança NotFoundException quando a campanha não existe', async () => {
    (mockRepo.findById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute('camp-999', { name: 'x' } as any)).rejects.toThrow(NotFoundException);
  });

  it('atualiza só os campos informados', async () => {
    (mockRepo.update as jest.Mock).mockResolvedValue({ ...existing, isActive: false });
    await useCase.execute('camp-001', { isActive: false } as any);
    expect(mockRepo.update).toHaveBeenCalledWith('camp-001', { isActive: false });
  });

  it('valida a combinação de startDate/endDate contra os valores existentes quando só um é informado', async () => {
    (mockRepo.update as jest.Mock).mockResolvedValue(existing);
    // Só troca endDate para antes do startDate existente (2026-11-01) — deve rejeitar.
    await expect(useCase.execute('camp-001', { endDate: '2026-10-01' } as any)).rejects.toThrow(BadRequestException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });
});
