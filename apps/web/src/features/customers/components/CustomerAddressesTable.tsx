'use client';

import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { Customer } from '@/features/customers/types/customer.types';
import { EmptyState } from '@/components/ui/EmptyState';

interface CustomerAddressesTableProps {
    customers: Customer[];
    totalCount: number;
    currentPage: number;
    itemsPerPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (count: number) => void;
}

export function CustomerAddressesTable({
    customers,
    totalCount,
    currentPage,
    itemsPerPage,
    totalPages,
    onPageChange,
    onItemsPerPageChange,
}: CustomerAddressesTableProps) {
    if (totalCount === 0) {
        return (
            <EmptyState
                icon={MapPin}
                title="Nenhum endereço encontrado"
                description="Nenhum cliente corresponde à busca/filtros atuais."
            />
        );
    }

    return (
        <>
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

            <div className="bg-white rounded-lg border-2 border-gray-300 overflow-hidden mb-6">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Cliente</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Endereço</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Cidade</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Estado</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">CEP</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">País</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {customers.map((customer) => (
                                <tr key={customer.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-6 py-4 text-gray-900 font-medium">{customer.name}</td>
                                    <td className="px-6 py-4 text-gray-600">{customer.address || '—'}</td>
                                    <td className="px-6 py-4 text-gray-600">{customer.city || '—'}</td>
                                    <td className="px-6 py-4 text-gray-600">{customer.state || '—'}</td>
                                    <td className="px-6 py-4 text-gray-600">{customer.zipCode || '—'}</td>
                                    <td className="px-6 py-4 text-gray-600">{customer.country || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mb-6">
                    <button
                        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="p-2 border-2 border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-sm text-gray-600">Página {currentPage} de {totalPages}</span>
                    <button
                        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 border-2 border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronRight className="w-4 h-4" />
                    </button>
                </div>
            )}
        </>
    );
}
