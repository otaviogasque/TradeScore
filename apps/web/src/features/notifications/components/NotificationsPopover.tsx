'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Check } from 'lucide-react';
import { useNotifications } from '@/features/notifications/hooks/useNotifications';
import { formatDate } from '@/lib/utils/formatters';

interface NotificationsPopoverProps {
    isCollapsed: boolean;
}

const MAX_VISIBLE = 8;

export function NotificationsPopover({ isCollapsed }: NotificationsPopoverProps) {
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
    const [isOpen, setIsOpen] = useState(false);
    const [panelPosition, setPanelPosition] = useState<{ top: number; left: number } | null>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);

    const toggleOpen = () => {
        if (!isOpen && buttonRef.current) {
            const rect = buttonRef.current.getBoundingClientRect();
            setPanelPosition({ top: rect.top, left: rect.right + 8 });
        }
        setIsOpen(prev => !prev);
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                buttonRef.current && !buttonRef.current.contains(event.target as Node) &&
                panelRef.current && !panelRef.current.contains(event.target as Node)
            ) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const visibleNotifications = notifications.slice(0, MAX_VISIBLE);

    return (
        <>
            <button
                ref={buttonRef}
                onClick={toggleOpen}
                className={`relative w-full flex items-center gap-3 px-3 py-3 rounded-lg mb-1 transition ${isCollapsed ? 'justify-center' : ''
                    } ${isOpen ? 'bg-[#111111] text-white' : 'text-slate-400 hover:bg-[#101828] hover:text-white'}`}
                title={isCollapsed ? 'Notificações' : ''}
            >
                <Bell className="w-5 h-5 flex-shrink-0" />
                {unreadCount > 0 && (
                    <span className="absolute top-2 left-6 w-2 h-2 rounded-full bg-blue-500" />
                )}
                {!isCollapsed && <span className="text-sm font-semibold whitespace-nowrap text-[13px]">Notificações</span>}
            </button>

            {isOpen && panelPosition && (
                <div
                    ref={panelRef}
                    style={{ position: 'fixed', top: panelPosition.top, left: panelPosition.left }}
                    className="z-50 w-96 max-h-[70vh] flex flex-col bg-white rounded-lg shadow-xl border border-gray-200"
                >
                    <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
                        <div className="flex items-center gap-2">
                            <h3 className="text-gray-900 text-[15px] font-semibold">Notificações</h3>
                            {unreadCount > 0 && (
                                <span className="bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                                    {unreadCount}
                                </span>
                            )}
                        </div>
                        {unreadCount > 0 && (
                            <button
                                onClick={markAllAsRead}
                                className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium"
                            >
                                <CheckCheck className="w-3.5 h-3.5" />
                                Marcar todas como lidas
                            </button>
                        )}
                    </div>

                    <div className="overflow-y-auto">
                        {visibleNotifications.length === 0 ? (
                            <div className="text-center py-12 text-gray-400">
                                <Bell className="w-10 h-10 mx-auto mb-2 opacity-30" />
                                <p className="text-sm">Nenhuma notificação</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-100">
                                {visibleNotifications.map(notification => (
                                    <div
                                        key={notification.id}
                                        className={`flex items-start gap-3 px-4 py-3 transition-colors ${notification.read ? '' : 'bg-blue-50'}`}
                                    >
                                        <div className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${notification.read ? 'bg-gray-300' : 'bg-blue-500'}`} />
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
                </div>
            )}
        </>
    );
}
