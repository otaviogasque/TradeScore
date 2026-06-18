'use client';

import { useState, useMemo, useEffect } from 'react';
import { Search, X, Eye, CheckCircle } from 'lucide-react';
import { Debtor } from '@/types';
import { debtorsService } from '@/features/debtors/services/debtors.service';
import { formatCurrency, formatCPFCNPJ, formatPhone } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/Button';

interface SearchDebtorModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSelectDebtor: (debtorId: string) => void;
}

export function SearchDebtorModal({ isOpen, onClose, onSelectDebtor }: SearchDebtorModalProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedDebtorId, setSelectedDebtorId] = useState<string | null>(null);
    const [debtors, setDebtors] = useState<Debtor[]>([]);

    useEffect(() => {
        if (!isOpen) return;
        debtorsService.list().then(data => setDebtors(data)).catch(() => {});
    }, [isOpen]);

    const inadimplenteDebtors = useMemo(() => {
        return debtors
            .filter(debtor => debtor.status === 'ativo')
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }, [debtors]);

    const filteredDebtors = useMemo(() => {
        if (!searchTerm) return inadimplenteDebtors;

        const term = searchTerm.toLowerCase();
        return inadimplenteDebtors.filter(debtor => {
            return (
                debtor.name.toLowerCase().includes(term) ||
                debtor.email.toLowerCase().includes(term) ||
                debtor.phone.includes(searchTerm) ||
                debtor.cpfCnpj.includes(searchTerm) ||
                (debtor.product && debtor.product.toLowerCase().includes(term))
            );
        });
    }, [inadimplenteDebtors, searchTerm]);

    const handleSelectDebtor = (debtorId: string) => {
        setSelectedDebtorId(debtorId);
    };

    const handleConfirmSelection = () => {
        if (selectedDebtorId) {
            onSelectDebtor(selectedDebtorId);
            setSearchTerm('');
            setSelectedDebtorId(null);
            onClose();
        }
    };

    const handleClose = () => {
        setSearchTerm('');
        setSelectedDebtorId(null);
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
                            placeholder="Buscar por nome, e-mail, telefone, CPF ou produto..."
                            className="w-full h-12 pl-12 pr-4 border-2 border-gray-300 rounded-md bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#0066ff] transition-colors"
                            autoFocus
                        />
                    </div>
                    <p className="text-sm text-gray-600 mt-2">
                        {filteredDebtors.length} aluno(s) inadimplente(s) encontrado(s)
                    </p>
                </div>

                {/* Results List */}
                <div className="flex-1 overflow-y-auto p-6">
                    {filteredDebtors.length === 0 ? (
                        <div className="text-center py-12">
                            <p className="text-gray-500">
                                {searchTerm
                                    ? 'Nenhum aluno encontrado com os critérios de busca'
                                    : 'Nenhum aluno inadimplente disponível para negociação'}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredDebtors.map((debtor) => {
                                const isSelected = selectedDebtorId === debtor.id;
                                return (
                                    <div
                                        key={debtor.id}
                                        className={`p-4 border-2 rounded-lg transition-all cursor-pointer group ${isSelected
                                                ? 'border-[#0066ff] bg-blue-50 shadow-md'
                                                : 'border-gray-200 hover:border-[#0066ff] hover:bg-blue-50/50'
                                            }`}
                                        onClick={() => handleSelectDebtor(debtor.id)}
                                    >
                                        <div className="flex items-start justify-between">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-3 mb-2">
                                                    <h3 className="text-gray-900">{debtor.name}</h3>
                                                    <span className="inline-block px-2 py-1 rounded-full text-xs capitalize bg-red-100 text-red-800">
                                                        Inadimplente
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-2 text-sm">
                                                    <div>
                                                        <p className="text-gray-500 text-xs">E-mail</p>
                                                        <p className="text-gray-900">{debtor.email}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-500 text-xs">Telefone</p>
                                                        <p className="text-gray-900">{formatPhone(debtor.phone)}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-500 text-xs">CPF/CNPJ</p>
                                                        <p className="text-gray-900">{formatCPFCNPJ(debtor.cpfCnpj)}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-500 text-xs">Produto</p>
                                                        <p className="text-gray-900">{debtor.product || 'N/A'}</p>
                                                    </div>
                                                </div>

                                                <div className="mt-3 pt-3 border-t border-gray-200">
                                                    <div className="flex items-center justify-between">
                                                        <div>
                                                            <p className="text-gray-500 text-xs">Valor em Aberto</p>
                                                            <p className="text-gray-900">{formatCurrency(debtor.debtAmount)}</p>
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
                            disabled={!selectedDebtorId}
                        >
                            Confirmar
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

