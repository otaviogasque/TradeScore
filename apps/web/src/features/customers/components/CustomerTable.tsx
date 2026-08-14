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
    // `h-full flex flex-col`: o pai (Customers) entrega este componente dentro de
    // um flex item `flex-1 min-h-0`, então aqui a altura já está definida. Barra de
    // resultados e paginação são shrink-0; só a tabela/cards rolam. Ver PageShell.
    return (
        <div className="h-full flex flex-col">
            {/* Pagination Info and Controls */}
            <div className="shrink-0 mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <p className="text-text-secondary text-body-md">
                    Exibindo <span className="text-body-md-semi text-text-primary">{customers.length}</span> de{' '}
                    <span className="text-body-md-semi text-text-primary">{totalCount}</span> resultado(s)
                </p>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <label className="text-text-secondary text-body-md whitespace-nowrap">Itens por página:</label>
                    <select
                        value={itemsPerPage}
                        onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
                        className="px-3 py-1.5 border-2 border-light-400 rounded-sm bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent text-body-md"
                    >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                    </select>
                </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:flex flex-1 min-h-0 flex-col bg-white rounded-sm border-2 border-light-400 overflow-hidden mb-4">
                <div className="flex-1 min-h-0 overflow-auto">
                    <table className="w-full text-body-md">
                        <thead>
                            <tr>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Status Atual</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Nome do Aluno</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Email</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Telefone</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor Atualizado</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Vencido Há</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Última Atualização</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Criado por</th>
                                <th className="th-sticky px-6 py-3 text-center text-text-secondary text-label-bold uppercase tracking-wider">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-light-400">
                            {customers.map(customer => (
                                <tr key={customer.id} className="hover:bg-light-200">
                                    <td className="px-6 py-4">
                                        <span className={`inline-block whitespace-nowrap px-3 py-1 rounded-full text-body-md ${getStatusColor(customer.status)}`}>
                                            {getStatusLabel(customer.status)}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-text-primary">{customer.name}</td>
                                    <td className="px-6 py-4 text-text-secondary">{customer.email ?? '—'}</td>
                                    <td className="px-6 py-4 text-text-secondary">{customer.phone ? formatPhone(customer.phone) : '—'}</td>
                                    <td className="px-6 py-4 text-text-primary">{formatCurrency(customer.openAmount)}</td>
                                    <td className="px-6 py-4 text-text-secondary">{getDaysOverdue(customer.oldestOverdueDueDate)} dias</td>
                                    <td className="px-6 py-4 text-text-secondary">{formatDate(customer.updatedAt)}</td>
                                    <td className="px-6 py-4 text-text-secondary">{customer.createdBy?.name ?? '—'}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-center gap-2">
                                            <button
                                                onClick={() => onViewDetails(customer)}
                                                className="p-2 text-brand hover:bg-brand/10 rounded-sm"
                                                title="Abrir Perfil"
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                            {onDelete && (
                                                <button
                                                    onClick={() => onDelete(customer)}
                                                    className="p-2 text-black hover:bg-light-200 rounded-sm"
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

            {/* Mobile Cards — no mobile é esta lista que rola, não a tabela */}
            <div className="lg:hidden flex-1 min-h-0 overflow-auto space-y-4 mb-4">
                {customers.map(customer => (
                    <div key={customer.id} className="bg-white rounded-sm border-2 border-light-400 p-4">
                        <div className="flex items-start justify-between mb-3">
                            <div className="flex-1">
                                <h3 className="text-body-md-semi text-text-primary mb-1">{customer.name}</h3>
                                <span className={`inline-block whitespace-nowrap px-3 py-1 rounded-full text-body-md ${getStatusColor(customer.status)}`}>
                                    {getStatusLabel(customer.status)}
                                </span>
                            </div>
                            <div className="flex items-center gap-1 ml-2">
                                <button
                                    onClick={() => onViewDetails(customer)}
                                    className="p-2 text-brand hover:bg-brand/10 rounded-sm"
                                    title="Abrir Perfil"
                                >
                                    <Eye className="w-5 h-5" />
                                </button>
                                {onDelete && (
                                    <button
                                        onClick={() => onDelete(customer)}
                                        className="p-2 text-black hover:bg-light-200 rounded-sm"
                                        title="Remover"
                                    >
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="space-y-2 text-body-md">
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Email:</span>
                                <span className="text-text-primary truncate ml-2">{customer.email ?? '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Telefone:</span>
                                <span className="text-text-primary">{customer.phone ? formatPhone(customer.phone) : '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Valor:</span>
                                <span className="text-text-primary text-body-md-semi">{formatCurrency(customer.openAmount)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Vencido há:</span>
                                <span className="text-text-primary">{getDaysOverdue(customer.oldestOverdueDueDate)} dias</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Última atualização:</span>
                                <span className="text-text-primary">{formatDate(customer.updatedAt)}</span>
                            </div>
                            {customer.createdBy && (
                                <div className="flex justify-between">
                                    <span className="text-text-secondary">Criado por:</span>
                                    <span className="text-text-primary">{customer.createdBy.name}</span>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="shrink-0 flex items-center justify-center gap-2">
                    <button
                        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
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
                                className={`px-4 py-2 border-2 rounded-sm ${
                                    currentPage === pageNum
                                        ? 'bg-black text-white border-black'
                                        : 'border-light-400 hover:bg-light-200 text-text-primary'
                                }`}
                            >
                                {pageNum}
                            </button>
                        );
                    })}

                    <button
                        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            )}
        </div>
    );
}
