'use client';

import { User } from '@/types';
import { LogOut, Menu } from 'lucide-react';
import { useState } from 'react';

interface TopBarProps {
    currentUser: User;
    onLogout: () => void;
    onToggleMobileSidebar?: () => void;
}

export function TopBar({ currentUser, onLogout, onToggleMobileSidebar }: TopBarProps) {
    const [showUserMenu, setShowUserMenu] = useState(false);

    const getRoleLabel = (role: string) => {
        const roles: { [key: string]: string } = {
            admin: 'Administrador',
            manager: 'Gestor',
            operator: 'Operador',
        };
        return roles[role] || role;
    };

    return (
        <div className="bg-[#202427] h-14 flex items-center justify-between px-4 lg:px-6 border-b border-white/10">
            {/* Left side - Mobile menu button */}
            <div className="flex items-center gap-3">
                <button
                    onClick={onToggleMobileSidebar}
                    className="lg:hidden p-2 hover:bg-[#101828] rounded-lg transition text-white"
                    title="Menu"
                >
                    <Menu className="w-5 h-5" />
                </button>
            </div>

            {/* Right side - User info and actions */}
            <div className="flex items-center gap-2 lg:gap-3">
                <button
                    onClick={onLogout}
                    className="p-2 hover:bg-[#101828] rounded-lg transition text-white"
                    title="Sair"
                >
                    <LogOut className="w-5 h-5" />
                </button>
            </div>
        </div>
    );
}