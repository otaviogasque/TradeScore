import { api } from '@/lib/api/client';
import { Campaign, CreateCampaignPayload, UpdateCampaignPayload } from '@/features/campaigns/types/campaign.types';

export const campaignsService = {
    list: (onlyActive?: boolean): Promise<Campaign[]> =>
        api.get(`/campaigns${onlyActive ? '?onlyActive=true' : ''}`),

    create: (data: CreateCampaignPayload): Promise<Campaign> => api.post('/campaigns', data),

    update: (id: string, data: UpdateCampaignPayload): Promise<Campaign> => api.put(`/campaigns/${id}`, data),

    remove: (id: string) => api.delete(`/campaigns/${id}`),
};
