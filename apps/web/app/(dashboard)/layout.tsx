'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthContext } from '@/features/auth/contexts/AuthContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import { Menu } from 'lucide-react';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const { currentUser, isLoading, logout } = useAuthContext();
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
    const router = useRouter();
    const pathname = usePathname();
    const currentPage = pathname === '/' ? 'dashboard' : pathname.slice(1);

    useEffect(() => {
        if (!isLoading && !currentUser) {
            router.push('/login');
        }
    }, [isLoading, currentUser, router]);

    const handleLogout = async () => {
        await logout();
        router.push('/login');
    };

    const handleNavigate = (page: string) => {
        router.push(page === 'dashboard' ? '/' : `/${page}`);
        setIsMobileSidebarOpen(false);
    };

    if (isLoading || !currentUser) return null;

    return (
        <div className="flex h-screen bg-gray-50 overflow-hidden">
            {/* Mobile backdrop */}
            {isMobileSidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 lg:hidden"
                    onClick={() => setIsMobileSidebarOpen(false)}
                />
            )}

            {/* Mobile hamburger — visible only when sidebar is closed */}
            {!isMobileSidebarOpen && (
                <button
                    className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-black rounded-lg text-white"
                    onClick={() => setIsMobileSidebarOpen(true)}
                    title="Menu"
                >
                    <Menu className="w-5 h-5" />
                </button>
            )}

            {/* Sidebar */}
            <div className={`fixed lg:relative z-50 lg:z-auto h-full transition-transform duration-300 ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
                <Sidebar
                    currentUser={currentUser}
                    currentPage={currentPage}
                    onNavigate={handleNavigate}
                    isCollapsed={isCollapsed}
                    onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
                    onLogout={handleLogout}
                />
            </div>

            <div className="flex flex-col flex-1 min-w-0">
                {/* Barra superior global — sino de notificações fixo à direita,
                    presente em todas as telas. pl-16 no mobile evita o hambúrguer. */}
                <header className="flex items-center justify-end h-14 px-4 md:px-6 pl-16 lg:pl-6 border-b border-gray-200 bg-white flex-shrink-0">
                    <NotificationBell />
                </header>
                <main className="flex-1 overflow-y-auto min-w-0">
                    {children}
                </main>
            </div>
        </div>
    );
}
