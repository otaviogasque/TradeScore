'use client';

import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

import { Settings } from '@/features/settings/components/Settings';

export default function SettingsPage() {
    const currentUser = useAuthorizedUser('settings');
    if (!currentUser) return null;

    return <Settings currentUser={currentUser} />;
}
