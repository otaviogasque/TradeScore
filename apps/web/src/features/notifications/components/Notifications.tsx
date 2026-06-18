'use client';

import { User } from '@/types';
import { useNotifications } from '@/features/notifications/hooks/useNotifications';
import { Bell, CheckCheck, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatDate } from '@/lib/utils/formatters';

interface NotificationsProps {
    currentUser: User;
}

export function Notifications({ currentUser }: NotificationsProps) {
    const { notifications, isLoading, unreadCount, markAsRead, markAllAsRead } = useNotifications();

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
        );
    }

    return (
        <div className="p-6 max-w-3xl mx-auto">
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <Bell className="w-6 h-6 text-blue-600" />
                    <h1 className="text-2xl font-bold text-gray-900">Notificações</h1>
                    {unreadCount > 0 && (
                        <span className="bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                            {unreadCount}
                        </span>
                    )}
                </div>
                {unreadCount > 0 && (
                    <Button variant="outline" size="sm" onClick={markAllAsRead}>
                        <CheckCheck className="w-4 h-4 mr-2" />
                        Marcar todas como lidas
                    </Button>
                )}
            </div>

            {notifications.length === 0 ? (
                <div className="text-center py-16 text-gray-400">
                    <Bell className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>Nenhuma notificação</p>
                </div>
            ) : (
                <div className="space-y-2">
                    {notifications.map((notification: any) => (
                        <div
                            key={notification.id}
                            className={`flex items-start gap-4 p-4 rounded-lg border transition-colors ${
                                notification.read
                                    ? 'bg-white border-gray-200'
                                    : 'bg-blue-50 border-blue-200'
                            }`}
                        >
                            <div className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${notification.read ? 'bg-gray-300' : 'bg-blue-500'}`} />
                            <div className="flex-1 min-w-0">
                                <p className={`text-sm ${notification.read ? 'text-gray-700' : 'text-gray-900 font-medium'}`}>
                                    {notification.message}
                                </p>
                                <p className="text-xs text-gray-400 mt-1">
                                    {formatDate(notification.createdAt)}
                                </p>
                            </div>
                            {!notification.read && (
                                <button
                                    onClick={() => markAsRead(notification.id)}
                                    className="text-blue-500 hover:text-blue-700 flex-shrink-0"
                                    title="Marcar como lida"
                                >
                                    <Check className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

