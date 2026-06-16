'use client';

import { useState, useMemo, useEffect } from 'react';
import { User, PaymentLink, Negotiation } from '@/types';
import { getPaymentLinks, getNegotiations, getDebtors, fetchPaymentLinks, fetchNegotiations, fetchDebtors } from '@/utils/storage';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { Calendar, FileText, Link as LinkIcon, DollarSign, ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface MonthlyPaymentsProps {
    currentUser: User;
    onViewDebtor?: (debtorId: string) => void;
}

interface PaymentData {
    id: string;
    status: 'pendente' | 'pago' | 'expirado';
    dueDate: string;
    debtorName: string;
    attendantName: string;
    value: number;
    negotiationId: string;
    linkId: string;
    hasReceipt: boolean;
    debtorId: string;
}

export function MonthlyPayments({ currentUser, onViewDebtor }: MonthlyPaymentsProps) {
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    // Get all data
    const [allLinks, setAllLinks] = useState<PaymentLink[]>(getPaymentLinks());
    const [allNegotiations, setAllNegotiations] = useState<Negotiation[]>(getNegotiations());
    const [allDebtors, setAllDebtors] = useState<any[]>(getDebtors());

    useEffect(() => {
        fetchPaymentLinks().then(data => setAllLinks(data)).catch(() => {});
        fetchNegotiations().then(data => setAllNegotiations(data)).catch(() => {});
        fetchDebtors().then(data => setAllDebtors(data)).catch(() => {});
    }, []);

    // Filter payments by selected month/year
    const monthlyPayments = useMemo(() => {
        const payments: PaymentData[] = [];

        allLinks.forEach(link => {
            let dueDate = link.expiresAt;

            if (link.installmentId) {
                const negotiation = allNegotiations.find(n => n.id === link.negotiationId);
                if (negotiation && negotiation.negotiationInstallments) {
                    const installment = negotiation.negotiationInstallments.find((i: any) => i.id === link.installmentId);
                    if (installment && installment.dueDate) {
                        dueDate = installment.dueDate;
                    }
                }
            }

            if (!dueDate) return;
            const paymentDate = new Date(dueDate);
            const paymentMonth = paymentDate.getMonth();
            const paymentYear = paymentDate.getFullYear();

            if (paymentMonth === selectedMonth && paymentYear === selectedYear) {
                const negotiation = allNegotiations.find(n => n.id === link.negotiationId);
                const debtor = allDebtors.find(d => d.id === link.debtorId);

                payments.push({
                    id: link.id,
                    status: link.status,
                    dueDate: dueDate,
                    debtorName: debtor?.name || 'Desconhecido',
                    attendantName: negotiation?.createdByName || 'N/A',
                    value: link.valor,
                    negotiationId: link.negotiationId,
                    linkId: link.id,
                    hasReceipt: false,
                    debtorId: link.debtorId,
                });
            }
        });

        return payments.sort((a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime());
    }, [allLinks, allNegotiations, allDebtors, selectedMonth, selectedYear]);

    // Calculate summary
    const summary = useMemo(() => {
        const total = monthlyPayments.length;
        const paid = monthlyPayments.filter(p => p.status === 'pago').length;
        const pending = monthlyPayments.filter(p => p.status === 'pendente').length;
        const expired = monthlyPayments.filter(p => p.status === 'expirado').length;
        const totalValue = monthlyPayments.reduce((sum, p) => sum + p.value, 0);
        const paidValue = monthlyPayments.filter(p => p.status === 'pago').reduce((sum, p) => sum + p.value, 0);

        return { total, paid, pending, expired, totalValue, paidValue };
    }, [monthlyPayments]);

    const handlePreviousMonth = () => {
        if (selectedMonth === 0) {
            setSelectedMonth(11);
            setSelectedYear(selectedYear - 1);
        } else {
            setSelectedMonth(selectedMonth - 1);
        }
    };

    const handleNextMonth = () => {
        if (selectedMonth === 11) {
            setSelectedMonth(0);
            setSelectedYear(selectedYear + 1);
        } else {
            setSelectedMonth(selectedMonth + 1);
        }
    };

    const handleViewNegotiation = (debtorId: string) => {
        if (onViewDebtor) {
            onViewDebtor(debtorId);
        }
    };

    const handleViewLink = (linkId: string) => {
        const link = allLinks.find(l => l.id === linkId);
        if (link) {
            window.open(link.link, '_blank');
        }
    };

    const handleViewReceipt = (linkId: string) => {
        alert(`Ver comprovante: ${linkId}`);
    };

    const handleExportData = () => {
        alert('Exportar dados em desenvolvimento');
    };

    const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

    const [touchStart, setTouchStart] = useState<number | null>(null);
    const [touchEnd, setTouchEnd] = useState<number | null>(null);

    const minSwipeDistance = 50;

    const onTouchStart = (e: React.TouchEvent) => {
        setTouchEnd(null);
        setTouchStart(e.targetTouches[0].clientX);
    };

    const onTouchMove = (e: React.TouchEvent) => {
        setTouchEnd(e.targetTouches[0].clientX);
    };

    const onTouchEnd = () => {
        if (!touchStart || !touchEnd) return;

        const distance = touchStart - touchEnd;
        const isLeftSwipe = distance > minSwipeDistance;
        const isRightSwipe = distance < -minSwipeDistance;

        if (isLeftSwipe) handleNextMonth();
        if (isRightSwipe) handlePreviousMonth();
    };

    const getStatusBadge = (status: 'pendente' | 'pago' | 'expirado') => {
        switch (status) {
            case 'pago':
                return { variant: 'success' as const, label: 'Pago' };
            case 'pendente':
                return { variant: 'warning' as const, label: 'Pendente' };
            case 'expirado':
                return { variant: 'default' as const, label: 'Expirado' };
        }
    };

    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentPayments = monthlyPayments.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(monthlyPayments.length / itemsPerPage);

    return (
        <div className="p-4 md:p-6 lg:p-8 bg-gray-50 min-h-screen">
            {/* Header */}
            <div className="mb-4 md:mb-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-gray-900 text-[24px] font-semibold mb-2">Pagamentos do Mês</h1>
                        <p className="text-gray-600 text-sm md:text-base">Visualize todos os pagamentos programados para o mês selecionado</p>
                    </div>
                    <Button
                        variant="outline"
                        icon={Download}
                        onClick={handleExportData}
                        className="w-full md:w-auto"
                    >
                        <span className="hidden sm:inline">Exportar</span>
                        <span className="sm:hidden">Exportar</span>
                    </Button>
                </div>
            </div>

            {/* Month Selector */}
            <div className="bg-white rounded-lg shadow p-4 md:p-6 mb-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 md:gap-2 flex-1 justify-center overflow-hidden">
                        <button
                            onClick={handlePreviousMonth}
                            className="p-1.5 md:p-2 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
                            title="Mês anterior"
                        >
                            <ChevronLeft className="w-4 h-4 md:w-5 md:h-5 text-gray-600" />
                        </button>

                        <div
                            className="flex items-center gap-1 md:gap-2 overflow-x-auto px-2 md:px-4 flex-1 justify-center scrollbar-hide"
                            onTouchStart={onTouchStart}
                            onTouchMove={onTouchMove}
                            onTouchEnd={onTouchEnd}
                        >
                            {Array.from({ length: 5 }, (_, i) => {
                                const offset = i - 2;
                                let month = selectedMonth + offset;
                                let year = selectedYear;

                                while (month < 0) { month += 12; year -= 1; }
                                while (month > 11) { month -= 12; year += 1; }

                                const isSelected = offset === 0;
                                const hiddenOnMobile = Math.abs(offset) > 1;

                                return (
                                    <button
                                        key={i}
                                        onClick={() => {
                                            setSelectedMonth(month);
                                            setSelectedYear(year);
                                            setCurrentPage(1);
                                        }}
                                        className={`px-3 py-2 md:px-6 md:py-3 rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${hiddenOnMobile ? 'hidden md:block' : ''
                                            } ${isSelected
                                                ? 'text-[#0066ff] font-bold'
                                                : 'text-gray-500 hover:text-gray-700'
                                            }`}
                                    >
                                        <span className="hidden sm:inline">{monthNames[month]} {year}</span>
                                        <span className="sm:hidden">{monthNames[month].slice(0, 3)} {year}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            onClick={handleNextMonth}
                            className="p-1.5 md:p-2 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
                            title="Próximo mês"
                        >
                            <ChevronRight className="w-4 h-4 md:w-5 md:h-5 text-gray-600" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 mb-4 md:mb-6">
                <div className="bg-white rounded-lg shadow p-4 md:p-6">
                    <p className="text-gray-500 text-xs md:text-sm mb-1">Total de Pagamentos</p>
                    <p className="text-gray-900 text-xl md:text-2xl">{summary.total}</p>
                </div>
                <div className="bg-white rounded-lg shadow p-4 md:p-6">
                    <p className="text-gray-500 text-xs md:text-sm mb-1">Pagos</p>
                    <p className="text-green-600 text-xl md:text-2xl">{summary.paid}</p>
                </div>
                <div className="bg-white rounded-lg shadow p-4 md:p-6">
                    <p className="text-gray-500 text-xs md:text-sm mb-1">Pendentes</p>
                    <p className="text-yellow-600 text-xl md:text-2xl">{summary.pending}</p>
                </div>
                <div className="bg-white rounded-lg shadow p-4 md:p-6">
                    <p className="text-gray-500 text-xs md:text-sm mb-1">Valor Total</p>
                    <p className="text-blue-600 text-xl md:text-2xl">{formatCurrency(summary.totalValue)}</p>
                    <p className="text-green-600 text-xs mt-1">
                        Recebido: {formatCurrency(summary.paidValue)}
                    </p>
                </div>
            </div>

            {/* Pagination Info and Controls */}
            <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <p className="text-gray-600 text-sm">
                    Exibindo <span className="font-semibold text-gray-900">{currentPayments.length}</span> de <span className="font-semibold text-gray-900">{monthlyPayments.length}</span> resultado(s)
                </p>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full sm:w-auto">
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <label className="text-gray-600 text-sm whitespace-nowrap">Itens por página:</label>
                        <select
                            value={itemsPerPage}
                            onChange={(e) => {
                                setItemsPerPage(Number(e.target.value));
                                setCurrentPage(1);
                            }}
                            className="px-3 py-1.5 border border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent text-sm"
                        >
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                            <option value={100}>100</option>
                        </select>
                    </div>

                    {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                                disabled={currentPage === 1}
                                className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft className="w-4 h-4 md:w-5 md:h-5" />
                            </button>

                            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let pageNum;
                                if (totalPages <= 5) {
                                    pageNum = i + 1;
                                } else if (currentPage <= 3) {
                                    pageNum = i + 1;
                                } else if (currentPage >= totalPages - 2) {
                                    pageNum = totalPages - 4 + i;
                                } else {
                                    pageNum = currentPage - 2 + i;
                                }

                                return (
                                    <button
                                        key={pageNum}
                                        onClick={() => setCurrentPage(pageNum)}
                                        className={`px-3 py-1.5 md:px-4 md:py-2 border rounded-md text-sm ${currentPage === pageNum
                                            ? 'bg-[#0066ff] text-white border-[#0066ff]'
                                            : 'border-gray-300 hover:bg-gray-50 text-gray-700'
                                            }`}
                                    >
                                        {pageNum}
                                    </button>
                                );
                            })}

                            <button
                                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                                disabled={currentPage === totalPages}
                                className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronRight className="w-4 h-4 md:w-5 md:h-5" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Payments Table */}
            <div className="bg-white rounded-lg shadow">
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Data de Vencimento</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Aluno</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Atendente</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Valor</th>
                                <th className="px-6 py-3 text-center text-gray-700 text-xs uppercase tracking-wider">Negociação</th>
                                <th className="px-6 py-3 text-center text-gray-700 text-xs uppercase tracking-wider">Link</th>
                                <th className="px-6 py-3 text-center text-gray-700 text-xs uppercase tracking-wider">Comprovante</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {currentPayments.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                                        <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                                        <p>Nenhum pagamento encontrado para {monthNames[selectedMonth]} de {selectedYear}</p>
                                        <p className="text-sm mt-2">Selecione outro mês ou crie novos links de pagamento</p>
                                    </td>
                                </tr>
                            ) : (
                                currentPayments.map((payment) => {
                                    const statusBadge = getStatusBadge(payment.status);
                                    return (
                                        <tr key={payment.id} className="hover:bg-gray-50 transition-colors">
                                            <td className="px-6 py-4">
                                                <Badge variant={statusBadge.variant}>
                                                    {statusBadge.label}
                                                </Badge>
                                            </td>
                                            <td className="px-6 py-4 text-gray-900">
                                                {formatDate(payment.dueDate)}
                                            </td>
                                            <td className="px-6 py-4 text-gray-900">
                                                {payment.debtorName}
                                            </td>
                                            <td className="px-6 py-4 text-gray-600">
                                                {payment.attendantName}
                                            </td>
                                            <td className="px-6 py-4 text-gray-900 font-semibold">
                                                {formatCurrency(payment.value)}
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <button
                                                    onClick={() => handleViewNegotiation(payment.debtorId)}
                                                    className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg transition-colors inline-flex items-center justify-center"
                                                    title="Ver negociação"
                                                >
                                                    <DollarSign className="w-4 h-4" />
                                                </button>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <button
                                                    onClick={() => handleViewLink(payment.linkId)}
                                                    className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg transition-colors inline-flex items-center justify-center"
                                                    title="Abrir link de pagamento"
                                                >
                                                    <LinkIcon className="w-4 h-4" />
                                                </button>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <button
                                                    onClick={() => handleViewReceipt(payment.linkId)}
                                                    className={`p-2 rounded-lg transition-colors inline-flex items-center justify-center ${payment.hasReceipt
                                                        ? 'text-green-600 hover:bg-green-50'
                                                        : 'text-gray-300 cursor-not-allowed'
                                                        }`}
                                                    title={payment.hasReceipt ? 'Ver comprovante' : 'Sem comprovante'}
                                                    disabled={!payment.hasReceipt}
                                                >
                                                    <FileText className="w-4 h-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}