'use client';

import { User } from '@/types';
import { canViewModule } from '@/lib/utils/permissions';
import {
    Users,
    MessageSquare,
    CreditCard,
    FileText,
    UserCog,
    ChevronLeft,
    ChevronRight,
    LayoutDashboard,
    DollarSign,
    Calendar,
    BarChart2,
    Bell,
    Settings,
    ClipboardList,
    Receipt,
    TrendingUp
} from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import Vector from '@/components/ui/Vector';

interface SidebarProps {
    currentUser: User;
    currentPage: string;
    onNavigate: (page: string) => void;
    isCollapsed: boolean;
    onToggleCollapse: () => void;
}

interface MenuItem {
    id: string;
    label: string;
    icon: React.ReactNode;
    module: string;
}

export function Sidebar({ currentUser, currentPage, onNavigate, isCollapsed, onToggleCollapse }: SidebarProps) {
    const menuItems = [
        { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5 flex-shrink-0" />, module: 'debtors' },
        { id: 'debtors', label: 'Inadimplentes', icon: <Users className="w-5 h-5 flex-shrink-0" />, module: 'debtors' },
        { id: 'negotiations', label: 'Gestão de Negociações', icon: <DollarSign className="w-5 h-5 flex-shrink-0" />, module: 'negotiations' },
        { id: 'payments', label: 'Pagamentos', icon: <Calendar className="w-5 h-5 flex-shrink-0" />, module: 'negotiations' },
        { id: 'commissions', label: 'Comissões', icon: <TrendingUp className="w-5 h-5 flex-shrink-0" />, module: 'negotiations' },
        { id: 'payment-methods', label: 'Formas de Pagamento', icon: <CreditCard className="w-5 h-5 flex-shrink-0" />, module: 'payment_methods' },
        { id: 'receipts', label: 'Comprovantes', icon: <Receipt className="w-5 h-5 flex-shrink-0" />, module: 'receipts' },
        { id: 'reports', label: 'Relatórios', icon: <BarChart2 className="w-5 h-5 flex-shrink-0" />, module: 'reports' },
{ id: 'notifications', label: 'Notificações', icon: <Bell className="w-5 h-5 flex-shrink-0" />, module: 'notifications' },
        { id: 'users', label: 'Usuários', icon: <UserCog className="w-5 h-5 flex-shrink-0" />, module: 'users' },
        { id: 'audit', label: 'Auditoria', icon: <ClipboardList className="w-5 h-5 flex-shrink-0" />, module: 'audit' },
        { id: 'settings', label: 'Configurações', icon: <Settings className="w-5 h-5 flex-shrink-0" />, module: 'settings' },
    ];

    const visibleMenuItems = menuItems.filter(item =>
        canViewModule(currentUser.role, item.module as any)
    );

    return (
        <div className={`bg-[#202427] text-white flex flex-col h-screen transition-all duration-300 ${isCollapsed ? 'w-16' : 'w-56'
            }`}>
            {/* Logo no topo - sempre visível */}
            <div className="p-3 border-b border-white/10 flex items-center justify-center h-16">
                {!isCollapsed && <Logo size="small" />}
                {isCollapsed && (
                    <div className="w-6 h-6">
                        <Vector />
                    </div>
                )}
            </div>

            <nav className="flex-1 overflow-y-auto scrollbar-hide pt-[16px] pr-[12px] pb-[12px] pl-[12px]">
                {visibleMenuItems.map(item => (
                    <button
                        key={item.id}
                        onClick={() => onNavigate(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg mb-1 transition ${isCollapsed ? 'justify-center' : ''
                            } ${currentPage === item.id
                                ? 'bg-[#0066ff] text-white'
                                : 'text-[#4A5565] hover:bg-[#101828]'
                            }`}
                        title={isCollapsed ? item.label : ''}
                    >
                        {item.icon}
                        {!isCollapsed && <span className="text-sm font-semibold whitespace-nowrap text-[13px]">{item.label}</span>}
                    </button>
                ))}
            </nav>

            <div className="p-3 border-t border-white/10 hidden lg:block">
                <button
                    onClick={onToggleCollapse}
                    className="w-full flex items-center justify-center p-3 text-[#4A5565] hover:bg-[#101828] rounded-lg transition"
                    title={isCollapsed ? 'Expandir menu' : 'Recolher menu'}
                >
                    {isCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
                </button>
            </div>
        </div>
    );
}
