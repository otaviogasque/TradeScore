'use client';

import { useState, useEffect } from 'react';
import { User } from '@/types';
import { getCurrentUser, setCurrentUser, clearCurrentUser } from '@/utils/storage';
import { Login } from '@/features/auth/components/Login';
import { Sidebar } from '@/components/Sidebar';
import { TopBar } from '@/components/TopBar';
import { Dashboard } from '@/features/dashboard/components/Dashboard';
import { Debtors } from '@/features/debtors/components/Debtors';
import { Negotiations } from '@/features/negotiations/components/Negotiations';
import { MonthlyPayments } from '@/features/payments/components/MonthlyPayments';
import { Commissions } from '@/features/commissions/components/Commissions';
import { PaymentMethods } from '@/features/payments/components/PaymentMethods';
import { Users } from '@/features/users/components/Users';

export default function DashboardPage() {
    const [currentUser, setCurrentUserState] = useState<User | null>(null);
    const [currentPage, setCurrentPage] = useState('dashboard');
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
    const [selectedDebtorId, setSelectedDebtorId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const user = getCurrentUser();
        if (user) setCurrentUserState(user);
        setIsLoading(false);
    }, []);

    const handleLogin = (user: User) => {
        setCurrentUser(user);
        setCurrentUserState(user);
    };

    const handleLogout = () => {
        clearCurrentUser();
        setCurrentUserState(null);
        setCurrentPage('dashboard');
    };

    const handleNavigate = (page: string) => {
        setCurrentPage(page);
        setSelectedDebtorId(null);
        setIsMobileSidebarOpen(false);
    };

    const handleViewDebtor = (debtorId: string) => {
        setSelectedDebtorId(debtorId);
        setCurrentPage('debtors');
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <p className="text-gray-600">Carregando...</p>
            </div>
        );
    }

    if (!currentUser) {
        return <Login onLogin={handleLogin} />;
    }

    const renderPage = () => {
        switch (currentPage) {
            case 'dashboard':
                return (
                    <Dashboard
                        currentUser={currentUser}
                        onNavigate={handleNavigate}
                        onCreateDebtor={() => handleNavigate('debtors')}
                    />
                );
            case 'debtors':
                return (
                    <Debtors
                        currentUser={currentUser}
                        selectedDebtorId={selectedDebtorId}
                        onClearSelection={() => setSelectedDebtorId(null)}
                    />
                );
            case 'negotiations':
                return (
                    <Negotiations
                        currentUser={currentUser}
                        onViewDebtor={handleViewDebtor}
                    />
                );
            case 'monthly-payments':
                return (
                    <MonthlyPayments
                        currentUser={currentUser}
                        onViewDebtor={handleViewDebtor}
                    />
                );
            case 'commissions':
                return <Commissions currentUser={currentUser} />;
            case 'payment-methods':
                return <PaymentMethods currentUser={currentUser} />;
            case 'users':
                return <Users currentUser={currentUser} />;
            default:
                return (
                    <Dashboard
                        currentUser={currentUser}
                        onNavigate={handleNavigate}
                        onCreateDebtor={() => handleNavigate('debtors')}
                    />
                );
        }
    };

    return (
        <div className="flex h-screen bg-gray-50 overflow-hidden">
            {/* Mobile Sidebar Overlay */}
            {isMobileSidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 lg:hidden"
                    onClick={() => setIsMobileSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <div className={`
        fixed lg:relative z-50 lg:z-auto h-full
        transition-transform duration-300
        ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
                <Sidebar
                    currentUser={currentUser}
                    currentPage={currentPage}
                    onNavigate={handleNavigate}
                    isCollapsed={isCollapsed}
                    onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
                />
            </div>

            {/* Main Content */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <TopBar
                    currentUser={currentUser}
                    onLogout={handleLogout}
                    onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
                />
                <main className="flex-1 overflow-y-auto">
                    {renderPage()}
                </main>
            </div>
        </div>
    );
}