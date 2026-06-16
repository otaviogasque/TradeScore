import { useState, useEffect } from 'react';
import { settingsService } from '@/features/settings/services/settings.service';

export function useSettings() {
    const [settings, setSettings] = useState<Record<string, string>>({});
    const [isLoading, setIsLoading] = useState(false);

    const fetchSettings = async () => {
        setIsLoading(true);
        try {
            const data = await settingsService.getAll();
            setSettings(data);
            return data;
        } finally {
            setIsLoading(false);
        }
    };

    const updateSetting = async (key: string, value: string) => {
        await settingsService.update(key, value);
        setSettings(prev => ({ ...prev, [key]: value }));
    };

    const bulkUpdateSettings = async (data: Record<string, string>) => {
        const result = await settingsService.bulkUpdate(data);
        setSettings(result);
        return result;
    };

    useEffect(() => {
        fetchSettings();
    }, []);

    return { settings, isLoading, fetchSettings, updateSetting, bulkUpdateSettings };
}
