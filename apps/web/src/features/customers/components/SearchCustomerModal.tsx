'use client';

import { useState, useMemo, useEffect } from 'react';
import { Search, X, Eye, CheckCircle } from 'lucide-react';
import { Customer } from '@/features/customers/types/customer.types';
import { customersService } from '@/features/customers/services/customers.service';
import { formatCurrency, formatCPFCNPJ, formatPhone } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/Button';

interface SearchCustomerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSelectCustomer: (customerId: string) => void;
}

export function SearchCustomerModal({ isOpen, onClose, onSelectCustomer }: SearchCustomerModalProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
    const [customers, setCustomers] = useState<Customer[]>([]);

    useEffect(() => {
        if (!isOpen) return;
        // Sem busca: pega a base inteira (cacheada — ver ListCustomersUseCase),
        // senão a lista inicial mostrava só a primeira página (25 clientes).
        // Com busca: usa a paginação/filtro do backend, rápido por natureza
        // (poucos resultados), sem cair no full-scan cacheado a cada tecla.
        const params = searchTerm ? { search: searchTerm } : { all: true as const };
        customersService.list(params).then(data => setCustomers(data)).catch(() => {});
    }, [isOpen, searchTerm]);

    const inadimplenteCustomers = useMemo(() => {
        return customers
            .filter(customer => customer.status === 'ativo')
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }, [customers]);

    const handleSelectCustomer = (customerId: string) => {
        setSelectedCustomerId(customerId);
    };

    const handleConfirmSelection = () => {
        if (selectedCustomerId) {
            onSelectCustomer(selectedCustomerId);
            setSearchTerm('');
            setSelectedCustomerId(null);
            onClose();
        }
    };

    const handleClose = () => {
        setSearchTerm('');
        setSelectedCustomerId(null);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-200">
                    <div>
                        <h2 className="text-gray-900">Selecionar Aluno para Negociação</h2>
                        <p className="text-gray-600 text-sm mt-1">
                            Selecione um aluno inadimplente para iniciar uma nova negociação
                        </p>
                    </div>
                    <button
                        onClick={handleClose}
                        className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Search Bar */}
                <div className="p-6 border-b border-gray-200">
                    <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Buscar por nome, e-mail ou CPF..."
                            className="w-full h-12 pl-12 pr-4 border-2 border-gray-300 rounded-md bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#0066ff] transition-colors"
                            autoFocus
                        />
                    </div>
                    <p className="text-sm text-gray-600 mt-2">
                        {inadimplenteCustomers.length} aluno(s) inadimplente(s) encontrado(s)
                    </p>
                </div>

                {/* Results List */}
                <div className="flex-1 overflow-y-auto p-6">
                    {inadimplenteCustomers.length === 0 ? (
                        <div className="text-center py-12">
                            <p className="text-gray-500">
                                {searchTerm
                                    ? 'Nenhum aluno encontrado com os critérios de busca'
                                    : 'Nenhum aluno inadimplente disponível para negociação'}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {inadimplenteCustomers.map((customer) => {
                                const isSelected = selectedCustomerId === customer.id;
                                return (
                                    <div
                                        key={customer.id}
                                        className={`p-4 border-2 rounded-lg transition-all cursor-pointer group ${isSelected
                                                ? 'border-[#0066ff] bg-blue-50 shadow-md'
                                                : 'border-gray-200 hover:border-[#0066ff] hover:bg-blue-50/50'
                                            }`}
                                        onClick={() => handleSelectCustomer(customer.id)}
                                    >
                                        <div className="flex items-start justify-between">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-3 mb-2">
                                                    <h3 className="text-gray-900">{customer.name}</h3>
                                                    <span className="inline-block px-3 py-1 rounded-full text-sm font-normal capitalize bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]">
                                                        Inadimplente
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-2 text-sm">
                                                    <div>
                                                        <p className="text-gray-500 text-xs">E-mail</p>
                                                        <p className="text-gray-900">{customer.email ?? '-'}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-500 text-xs">Telefone</p>
                                                        <p className="text-gray-900">{customer.phone ? formatPhone(customer.phone) : '-'}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-500 text-xs">CPF/CNPJ</p>
                                                        <p className="text-gray-900">{customer.cpfCnpj ? formatCPFCNPJ(customer.cpfCnpj) : '-'}</p>
                                                    </div>
                                                </div>

                                                <div className="mt-3 pt-3 border-t border-gray-200">
                                                    <div className="flex items-center justify-between">
                                                        <div>
                                                            <p className="text-gray-500 text-xs">Valor em Aberto</p>
                                                            <p className="text-gray-900">{formatCurrency(customer.openAmount)}</p>
                                                        </div>
                                                        <div className={`transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                                                            {isSelected ? (
                                                                <CheckCircle className="w-6 h-6 text-[#0066ff] fill-[#0066ff]/10" />
                                                            ) : (
                                                                <Eye className="w-5 h-5 text-[#0066ff]" />
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-6 border-t border-gray-200 bg-gray-50">
                    <div className="flex justify-end gap-3">
                        <Button variant="outline" icon={X} onClick={handleClose}>
                            Cancelar
                        </Button>
                        <Button
                            variant="primary"
                            icon={Eye}
                            onClick={handleConfirmSelection}
                            disabled={!selectedCustomerId}
                        >
                            Confirmar
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
