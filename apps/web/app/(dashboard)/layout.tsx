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
        <div className="flex h-screen bg-[#f5f5f5] overflow-hidden">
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

            {/* Sem topbar — sino de notificações flutua sobre o conteúdo, fixo no
                canto superior direito, presente em todas as telas.
                top-1 (era top-4): a 16px o sino ficava rente ao botão de ação
                primária das telas de listagem ("Nova Forma de Pagamento" e
                companhia), que começa em ~52px do topo. */}
            <div className="fixed top-1 right-4 z-50">
                <NotificationBell />
            </div>

            <div className="flex flex-col flex-1 min-w-0">
                {/* pt-14 reserva espaço pro botão de menu fixo (top-4 left-4, z-50) no
                    mobile — sem isso, ele fica sobreposto a qualquer botão/seta que a
                    página coloque no canto superior esquerdo do próprio conteúdo (ex.:
                    seta "Voltar" do Detalhe do Cliente), interceptando o clique. */}
                <main className="flex-1 overflow-y-auto min-w-0 pt-14 lg:pt-0">
                    {children}
                </main>
            </div>
        </div>
    );
}
