'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, Check } from 'lucide-react';
import { useNotifications } from '@/features/notifications/hooks/useNotifications';
import { formatDate } from '@/lib/utils/formatters';

// Sino de notificações fixo no topo (canto direito), presente em todas as telas
// via DashboardLayout. Substitui o antigo item no menu lateral, que parecia levar
// a uma tela mas só abria um popup.
export function NotificationBell() {
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [tab, setTab] = useState<'unread' | 'read'>('unread');
    const containerRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    // Posição do painel (viewport). O painel é renderizado via PORTAL no body com
    // position:fixed — assim ele nunca fica preso a um stacking context nem é
    // sobreposto pelos gráficos (recharts) do Dashboard, que causavam o painel
    // "sumir"/ficar transparente quando ele ficava dentro do fluxo da página.
    const [panelPos, setPanelPos] = useState<{ top: number; right: number } | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        const updatePosition = () => {
            if (!buttonRef.current) return;
            const rect = buttonRef.current.getBoundingClientRect();
            setPanelPos({ top: rect.bottom + 8, right: Math.max(8, window.innerWidth - rect.right) });
        };
        updatePosition();
        window.addEventListener('scroll', updatePosition, true);
        window.addEventListener('resize', updatePosition);
        return () => {
            window.removeEventListener('scroll', updatePosition, true);
            window.removeEventListener('resize', updatePosition);
        };
    }, [isOpen]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            const outsideButton = containerRef.current && !containerRef.current.contains(target);
            const outsidePanel = panelRef.current && !panelRef.current.contains(target);
            if (outsideButton && (outsidePanel || !panelRef.current)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const readCount = notifications.length - unreadCount;
    const shown = notifications.filter(n => (tab === 'unread' ? !n.read : n.read));

    const handleNotificationClick = (notification: { id: string; read: boolean; link?: string | null }) => {
        // Clicar marca como lida e navega para a página de origem (quando houver).
        if (!notification.read) markAsRead(notification.id);
        if (notification.link) {
            setIsOpen(false);
            router.push(notification.link);
        }
    };

    return (
        <div ref={containerRef} className="relative">
            <button
                ref={buttonRef}
                onClick={() => setIsOpen(o => !o)}
                className="relative p-2 rounded-full bg-white shadow text-text-secondary hover:bg-light-200 transition-colors"
                title="Notificações"
            >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-brand text-white text-label-bold flex items-center justify-center">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && panelPos && createPortal(
                <div
                    ref={panelRef}
                    style={{ position: 'fixed', top: panelPos.top, right: panelPos.right, zIndex: 9999 }}
                    className="w-96 max-h-[70vh] flex flex-col bg-white rounded-sm shadow-xl border border-light-400">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-light-400">
                        <h3 className="text-text-primary text-body-lg">Notificações</h3>
                        {unreadCount > 0 && (
                            <button
                                onClick={markAllAsRead}
                                className="flex items-center gap-1 text-caption text-brand hover:text-brand"
                            >
                                <CheckCheck className="w-3.5 h-3.5" />
                                Marcar todas como lidas
                            </button>
                        )}
                    </div>

                    {/* Abas Não lidas / Lidas */}
                    <div className="flex border-b border-light-400">
                        {([['unread', 'Não lidas', unreadCount], ['read', 'Lidas', readCount]] as const).map(([key, label, count]) => (
                            <button
                                key={key}
                                onClick={() => setTab(key)}
                                className={`flex-1 py-2 text-body-md transition-colors border-b-2 ${
                                    tab === key
                                        ? 'border-[#0066ff] text-brand'
                                        : 'border-transparent text-text-secondary hover:text-text-primary'
                                }`}
                            >
                                {label} ({count})
                            </button>
                        ))}
                    </div>

                    <div className="overflow-y-auto">
                        {shown.length === 0 ? (
                            <div className="text-center py-12 text-text-secondary">
                                <Bell className="w-10 h-10 mx-auto mb-2 opacity-30" />
                                <p className="text-body-md">{tab === 'unread' ? 'Nenhuma notificação não lida' : 'Nenhuma notificação lida'}</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-light-400">
                                {shown.map(notification => (
                                    <button
                                        key={notification.id}
                                        type="button"
                                        onClick={() => handleNotificationClick(notification)}
                                        className={`w-full text-left flex items-start gap-3 px-4 py-3 transition-colors hover:bg-light-200 ${notification.read ? '' : 'bg-brand/10'}`}
                                    >
                                        <div className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${notification.read ? 'bg-light-400' : 'bg-brand'}`} />
                                        <div className="flex-1 min-w-0">
                                            {notification.title && (
                                                <p className={`text-body-md-semi ${notification.read ? 'text-text-primary' : 'text-text-primary'}`}>{notification.title}</p>
                                            )}
                                            <p className={`text-body-md ${notification.read ? 'text-text-secondary' : 'text-text-primary'}`}>
                                                {notification.message}
                                            </p>
                                            <p className="text-caption text-text-secondary mt-1">{formatDate(notification.createdAt)}</p>
                                        </div>
                                        {!notification.read && (
                                            <span className="text-brand flex-shrink-0" title="Marcar como lida">
                                                <Check className="w-4 h-4" />
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>,
                document.body,
            )}
        </div>
    );
}
