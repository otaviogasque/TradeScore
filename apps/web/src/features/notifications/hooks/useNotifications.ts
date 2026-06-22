import { useState, useEffect } from 'react';
import { notificationsService } from '@/features/notifications/services/notifications.service';

export function useNotifications() {
    const [notifications, setNotificationsState] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [error, setError] = useState<string | null>(null);

    const fetchNotifications = async (unread?: boolean) => {
        setIsLoading(true);
        setError(null);
        try {
            const data = await notificationsService.list(unread);
            setNotificationsState(data);
            setUnreadCount(data.filter((n: any) => !n.read).length);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao carregar notificações');
            setNotificationsState([]);
        } finally {
            setIsLoading(false);
        }
    };

    const markAsRead = async (id: string) => {
        await notificationsService.markAsRead(id);
        await fetchNotifications();
    };

    const markAllAsRead = async () => {
        await notificationsService.markAllAsRead();
        await fetchNotifications();
    };

    useEffect(() => {
        fetchNotifications();
    }, []);

    return { notifications, isLoading, unreadCount, error, fetchNotifications, markAsRead, markAllAsRead };
}

