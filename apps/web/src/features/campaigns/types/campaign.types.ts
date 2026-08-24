export interface Campaign {
    id: string;
    name: string;
    description: string | null;
    startDate: string;
    endDate: string;
    maxDiscountPercent: number;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
}

export interface CreateCampaignPayload {
    name: string;
    description?: string;
    startDate: string;
    endDate: string;
    maxDiscountPercent: number;
    isActive?: boolean;
}

export type UpdateCampaignPayload = Partial<CreateCampaignPayload>;
