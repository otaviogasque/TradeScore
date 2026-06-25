'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { User } from '@/types';
import { getCurrentUser, clearCurrentUser } from '@/lib/utils/storage';
import { authService } from '@/features/auth/services/auth.service';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
    const router = useRouter();
    const pathname = usePathname();
    const currentPage = pathname === '/' ? 'dashboard' : pathname.slice(1);

    useEffect(() => {
        const user = getCurrentUser();
        if (!user) {
            router.push('/login');
        } else {
            setCurrentUser(user);
        }
    }, []);

    const handleLogout = async () => {
        await authService.logout();
        clearCurrentUser();
        router.push('/login');
    };

    const handleNavigate = (page: string) => {
        router.push(page === 'dashboard' ? '/' : `/${page}`);
        setIsMobileSidebarOpen(false);
    };

    if (!currentUser) return null;

    return (
        <div className="flex flex-col h-screen bg-gray-50 overflow-hidden">
            <TopBar
                currentUser={currentUser}
                onLogout={handleLogout}
                onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            />
            <div className="flex flex-1 overflow-hidden">
                {isMobileSidebarOpen && (
                    <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setIsMobileSidebarOpen(false)} />
                )}
                <div className={`fixed lg:relative z-50 lg:z-auto h-full transition-transform duration-300 ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
                    <Sidebar
                        currentUser={currentUser}
                        currentPage={currentPage}
                        onNavigate={handleNavigate}
                        isCollapsed={isCollapsed}
                        onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
                    />
                </div>
                <main className="flex-1 overflow-y-auto min-w-0">
                    {children}
                </main>
            </div>
        </div>
    );
}