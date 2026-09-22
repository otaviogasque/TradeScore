'use client';

import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

import { Campaigns } from '@/features/campaigns/components/Campaigns';

export default function CampaignsPage() {
    const currentUser = useAuthorizedUser('campaigns');
    if (!currentUser) return null;

    return <Campaigns currentUser={currentUser} />;
}
