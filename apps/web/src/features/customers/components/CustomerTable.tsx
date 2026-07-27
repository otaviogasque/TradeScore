'use client';

import { Eye, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Customer } from '@/features/customers/types/customer.types';
import { formatCurrency, formatDate, formatPhone, getStatusColor, getStatusLabel } from '@/lib/utils/formatters';

interface CustomerTableProps {
    customers: Customer[];
    totalCount: number;
    currentPage: number;
    itemsPerPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (count: number) => void;
    onViewDetails: (customer: Customer) => void;
    getDaysOverdue: (dueDate: string | null) => number;
    onDelete?: (customer: Customer) => void;
}

export function CustomerTable({
    customers,
    totalCount,
    currentPage,
    itemsPerPage,
    totalPages,
    onPageChange,
    onItemsPerPageChange,
    onViewDetails,
    getDaysOverdue,
    onDelete,
}: CustomerTableProps) {
    return (
        <>
            {/* Pagination Info and Controls */}
            <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <p className="text-gray-600 text-sm">
                    Exibindo <span className="font-semibold text-gray-900">{customers.length}</span> de{' '}
                    <span className="font-semibold text-gray-900">{totalCount}</span> resultado(s)
                </p>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <label className="text-gray-600 text-sm whitespace-nowrap">Itens por página:</label>
                    <select
                        value={itemsPerPage}
                        onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
                        className="px-3 py-1.5 border-2 border-gray-300 rounded-lg bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent text-sm"
                    >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                    </select>
                </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block bg-white rounded-lg border-2 border-gray-300 overflow-hidden mb-6">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Status Atual</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Nome do Aluno</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Email</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Telefone</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Valor Atualizado</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Vencido Há</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Última Atualização</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Criado por</th>
                                <th className="px-6 py-3 text-center text-[#808080] text-[10px] font-bold uppercase tracking-wider">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {customers.map(customer => (
                                <tr key={customer.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4">
                                        <span className={`inline-block whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal ${getStatusColor(customer.status)}`}>
                                            {getStatusLabel(customer.status)}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-gray-900">{customer.name}</td>
                                    <td className="px-6 py-4 text-gray-600">{customer.email ?? '—'}</td>
                                    <td className="px-6 py-4 text-gray-600">{customer.phone ? formatPhone(customer.phone) : '—'}</td>
                                    <td className="px-6 py-4 text-gray-900">{formatCurrency(customer.openAmount)}</td>
                                    <td className="px-6 py-4 text-gray-600">{getDaysOverdue(customer.oldestOverdueDueDate)} dias</td>
                                    <td className="px-6 py-4 text-gray-600">{formatDate(customer.updatedAt)}</td>
                                    <td className="px-6 py-4 text-gray-600">{customer.createdBy?.name ?? '—'}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-center gap-2">
                                            <button
                                                onClick={() => onViewDetails(customer)}
                                                className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg"
                                                title="Abrir Perfil"
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                            {onDelete && (
                                                <button
                                                    onClick={() => onDelete(customer)}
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
                {customers.map(customer => (
                    <div key={customer.id} className="bg-white rounded-lg border-2 border-gray-300 p-4">
                        <div className="flex items-start justify-between mb-3">
                            <div className="flex-1">
                                <h3 className="font-semibold text-gray-900 mb-1">{customer.name}</h3>
                                <span className={`inline-block whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal ${getStatusColor(customer.status)}`}>
                                    {getStatusLabel(customer.status)}
                                </span>
                            </div>
                            <div className="flex items-center gap-1 ml-2">
                                <button
                                    onClick={() => onViewDetails(customer)}
                                    className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg"
                                    title="Abrir Perfil"
                                >
                                    <Eye className="w-5 h-5" />
                                </button>
                                {onDelete && (
                                    <button
                                        onClick={() => onDelete(customer)}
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
                                <span className="text-gray-900 truncate ml-2">{customer.email ?? '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Telefone:</span>
                                <span className="text-gray-900">{customer.phone ? formatPhone(customer.phone) : '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Valor:</span>
                                <span className="text-gray-900 font-semibold">{formatCurrency(customer.openAmount)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Vencido há:</span>
                                <span className="text-gray-900">{getDaysOverdue(customer.oldestOverdueDueDate)} dias</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Última atualização:</span>
                                <span className="text-gray-900">{formatDate(customer.updatedAt)}</span>
                            </div>
                            {customer.createdBy && (
                                <div className="flex justify-between">
                                    <span className="text-gray-500">Criado por:</span>
                                    <span className="text-gray-900">{customer.createdBy.name}</span>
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
                        className="p-2 border-2 border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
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
                                className={`px-4 py-2 border-2 rounded-lg ${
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
                        className="p-2 border-2 border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            )}
        </>
    );
}
