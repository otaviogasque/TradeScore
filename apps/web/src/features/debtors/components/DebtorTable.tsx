'use client';

import { Eye, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Debtor } from '@/features/debtors/types/debtor.types';
import { formatCurrency, formatDate, formatPhone, getStatusColor, getStatusLabel } from '@/lib/utils/formatters';

interface DebtorTableProps {
    debtors: Debtor[];
    totalCount: number;
    currentPage: number;
    itemsPerPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (count: number) => void;
    onViewDetails: (debtor: Debtor) => void;
    getDaysOverdue: (debtDate: string) => number;
    onDelete?: (debtor: Debtor) => void;
}

export function DebtorTable({
    debtors,
    totalCount,
    currentPage,
    itemsPerPage,
    totalPages,
    onPageChange,
    onItemsPerPageChange,
    onViewDetails,
    getDaysOverdue,
    onDelete,
}: DebtorTableProps) {
    return (
        <>
            {/* Pagination Info and Controls */}
            <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <p className="text-gray-600 text-sm">
                    Exibindo <span className="font-semibold text-gray-900">{debtors.length}</span> de{' '}
                    <span className="font-semibold text-gray-900">{totalCount}</span> resultado(s)
                </p>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <label className="text-gray-600 text-sm whitespace-nowrap">Itens por pÃ¡gina:</label>
                    <select
                        value={itemsPerPage}
                        onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
                        className="px-3 py-1.5 border border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent text-sm"
                    >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                    </select>
                </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block bg-white rounded-lg shadow overflow-hidden mb-6">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Status Atual</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Nome do Aluno</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Email</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Telefone</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Valor Atualizado</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Vencido HÃ¡</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Ãšltima AtualizaÃ§Ã£o</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Criado por</th>
                                <th className="px-6 py-3 text-center text-gray-700 text-xs uppercase tracking-wider">AÃ§Ãµes</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {debtors.map(debtor => (
                                <tr key={debtor.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4">
                                        <span className={`px-3 py-1 rounded-full text-sm ${getStatusColor(debtor.status)}`}>
                                            {getStatusLabel(debtor.status)}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-gray-900">{debtor.name}</td>
                                    <td className="px-6 py-4 text-gray-600">{debtor.email}</td>
                                    <td className="px-6 py-4 text-gray-600">{formatPhone(debtor.phone)}</td>
                                    <td className="px-6 py-4 text-gray-900">{formatCurrency(debtor.totalDebt)}</td>
                                    <td className="px-6 py-4 text-gray-600">{getDaysOverdue(debtor.debtDate)} dias</td>
                                    <td className="px-6 py-4 text-gray-600">{formatDate(debtor.updatedAt)}</td>
                                    <td className="px-6 py-4 text-gray-600">{debtor.createdBy?.name ?? 'â€”'}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-center gap-2">
                                            <button
                                                onClick={() => onViewDetails(debtor)}
                                                className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg"
                                                title="Abrir Perfil"
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                            {onDelete && (
                                                <button
                                                    onClick={() => onDelete(debtor)}
                                                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                                                    title="Remover"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden space-y-4 mb-6">
                {debtors.map(debtor => (
                    <div key={debtor.id} className="bg-white rounded-lg shadow p-4">
                        <div className="flex items-start justify-between mb-3">
                            <div className="flex-1">
                                <h3 className="font-semibold text-gray-900 mb-1">{debtor.name}</h3>
                                <span className={`inline-block px-2 py-1 rounded-full text-xs ${getStatusColor(debtor.status)}`}>
                                    {getStatusLabel(debtor.status)}
                                </span>
                            </div>
                            <div className="flex items-center gap-1 ml-2">
                                <button
                                    onClick={() => onViewDetails(debtor)}
                                    className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg"
                                    title="Abrir Perfil"
                                >
                                    <Eye className="w-5 h-5" />
                                </button>
                                {onDelete && (
                                    <button
                                        onClick={() => onDelete(debtor)}
                                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                                        title="Remover"
                                    >
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="space-y-2 text-sm">
                            <div className="flex justify-between">
                                <span className="text-gray-500">Email:</span>
                                <span className="text-gray-900 truncate ml-2">{debtor.email}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Telefone:</span>
                                <span className="text-gray-900">{formatPhone(debtor.phone)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Valor:</span>
                                <span className="text-gray-900 font-semibold">{formatCurrency(debtor.totalDebt)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Vencido hÃ¡:</span>
                                <span className="text-gray-900">{getDaysOverdue(debtor.debtDate)} dias</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Ãšltima atualizaÃ§Ã£o:</span>
                                <span className="text-gray-900">{formatDate(debtor.updatedAt)}</span>
                            </div>
                            {debtor.createdBy && (
                                <div className="flex justify-between">
                                    <span className="text-gray-500">Criado por:</span>
                                    <span className="text-gray-900">{debtor.createdBy.name}</span>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2">
                    <button
                        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>

                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let pageNum: number;
                        if (totalPages <= 5) pageNum = i + 1;
                        else if (currentPage <= 3) pageNum = i + 1;
                        else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
                        else pageNum = currentPage - 2 + i;

                        return (
                            <button
                                key={pageNum}
                                onClick={() => onPageChange(pageNum)}
                                className={`px-4 py-2 border rounded-md ${
                                    currentPage === pageNum
                                        ? 'bg-[#0066ff] text-white border-[#0066ff]'
                                        : 'border-gray-300 hover:bg-gray-50 text-gray-700'
                                }`}
                            >
                                {pageNum}
                            </button>
                        );
                    })}

                    <button
                        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            )}
        </>
    );
}
