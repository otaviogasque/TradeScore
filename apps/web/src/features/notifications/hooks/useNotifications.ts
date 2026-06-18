import { useState, useEffect } from 'react';
import { notificationsService } from '@/features/notifications/services/notifications.service';
import { getNotifications, setNotifications } from '@/lib/utils/storage';

export function useNotifications() {
    const [notifications, setNotificationsState] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);

    const fetchNotifications = async (unread?: boolean) => {
        setIsLoading(true);
        try {
            const data = await notificationsService.list(unread);
            setNotificationsState(data);
            setNotifications(data);
            setUnreadCount(data.filter((n: any) => !n.read).length);
        } catch {
            setNotificationsState(getNotifications());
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

    return { notifications, isLoading, unreadCount, fetchNotifications, markAsRead, markAllAsRead };
}

