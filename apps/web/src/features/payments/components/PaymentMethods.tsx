'use client';

import { useState, useEffect } from 'react';
import { User, PaymentMethod } from '@/types';
import { paymentMethodsService } from '@/features/payments/services/payment-methods.service';
import { settingsService } from '@/features/settings/services/settings.service';
import { canCreateInModule, canDeleteInModule, canEditInModule } from '@/lib/utils/permissions';
import { formatCurrency } from '@/lib/utils/formatters';
import { Plus, CheckCircle, XCircle, ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';
import { PaymentMethodModal, PaymentMethodPayload } from './PaymentMethodModal';

interface PaymentMethodsProps {
    currentUser: User;
}

export function PaymentMethods({ currentUser }: PaymentMethodsProps) {
    const [paymentMethods, setPaymentMethodsState] = useState<PaymentMethod[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingMethod, setEditingMethod] = useState<PaymentMethod | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);
    const [expirationDays, setExpirationDays] = useState('7');
    const [savingExpiration, setSavingExpiration] = useState(false);

    useEffect(() => {
        paymentMethodsService.list().then((data: PaymentMethod[]) => {
            setPaymentMethodsState(data);
        }).catch(() => {});

        settingsService.getAll().then((data) => {
            if (data.payment_link_expiration_days) {
                setExpirationDays(data.payment_link_expiration_days);
            }
        }).catch(() => {});
    }, []);

    const handleSaveExpiration = async () => {
        setSavingExpiration(true);
        try {
            await settingsService.update('payment_link_expiration_days', expirationDays);
        } finally {
            setSavingExpiration(false);
        }
    };

    const handleCreate = () => {
        setEditingMethod(null);
        setShowModal(true);
    };

    const handleEdit = (method: PaymentMethod) => {
        setEditingMethod(method);
        setShowModal(true);
    };

    const handleSave = async (payload: PaymentMethodPayload) => {
        if (editingMethod) {
            await paymentMethodsService.update(editingMethod.id, payload);
        } else {
            await paymentMethodsService.create(payload);
        }
        const updated: PaymentMethod[] = await paymentMethodsService.list();
        setPaymentMethodsState(updated);
        setShowModal(false);
    };

    const handleRemove = async (method: PaymentMethod) => {
        if (!window.confirm(`Remover "${method.name}"? Esta ação não pode ser desfeita.`)) return;
        try {
            await paymentMethodsService.remove(method.id);
            const updated: PaymentMethod[] = await paymentMethodsService.list();
            setPaymentMethodsState(updated);
        } catch {
            alert('Erro ao remover a forma de pagamento. Tente novamente.');
        }
    };

    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentItems = paymentMethods.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(paymentMethods.length / itemsPerPage);

    return (
        <div className="p-8 bg-gray-50 min-h-screen">
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-gray-900 text-[24px] font-semibold mb-2">Formas de Pagamento</h1>
                    <p className="text-gray-600">Geração de links e métodos de pagamento</p>
                </div>
                {canCreateInModule(currentUser.role, 'payment_methods') && (
                    <Button variant="primary" size="md" icon={Plus} onClick={handleCreate}>
                        Nova Forma de Pagamento
                    </Button>
                )}
            </div>

            <div className="bg-white rounded-lg shadow p-6 mb-6">
                <h2 className="text-gray-900 font-semibold mb-4">Configurações de Link de Pagamento</h2>
                <div className="flex items-end gap-4">
                    <div className="w-72">
                        <FloatingLabelInput
                            label="Expiração do Link de Pagamento (dias)"
                            type="number"
                            min="1"
                            value={expirationDays}
                            onChange={(e) => setExpirationDays(e.target.value.replace(/\D/g, ''))}
                        />
                    </div>
                    <Button variant="primary" size="md" icon={Save} onClick={handleSaveExpiration} disabled={savingExpiration}>
                        {savingExpiration ? 'Salvando...' : 'Salvar'}
                    </Button>
                </div>
            </div>

            <div className="mb-4 flex items-center justify-between">
                <p className="text-gray-600">
                    Exibindo <span className="font-semibold text-gray-900">{currentItems.length}</span> de{' '}
                    <span className="font-semibold text-gray-900">{paymentMethods.length}</span> resultado(s)
                </p>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <label className="text-gray-600 text-sm">Itens por página:</label>
                        <select
                            value={itemsPerPage}
                            onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                            className="px-3 py-1.5 border border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent"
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
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let pageNum: number;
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
                                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                                disabled={currentPage === totalPages}
                                className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="bg-white rounded-lg shadow overflow-hidden">
                <table className="w-full text-sm">
                    <thead className="bg-white border-b border-gray-200">
                        <tr>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Habilitado</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Nome</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Max. de Parcelas</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Valor Mínimo de Parcela</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Tipo</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {currentItems.map(method => (
                            <tr key={method.id} className="hover:bg-gray-50">
                                <td className="px-6 py-4">
                                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm ${method.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                                        {method.enabled ? (
                                            <><CheckCircle className="w-3.5 h-3.5" />Sim</>
                                        ) : (
                                            <><XCircle className="w-3.5 h-3.5" />Não</>
                                        )}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-gray-900">{method.name}</td>
                                <td className="px-6 py-4 text-gray-900">{method.maxInstallments}</td>
                                <td className="px-6 py-4 text-gray-900">{formatCurrency(method.minInstallmentValue)}</td>
                                <td className="px-6 py-4 text-gray-900">{method.type === 'manual' ? 'Manual' : 'Automático'}</td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-2">
                                        {canEditInModule(currentUser.role, 'payment_methods') && (
                                            <button
                                                onClick={() => handleEdit(method)}
                                                className="px-3 py-2 text-[#0066ff] hover:bg-blue-50 rounded-lg uppercase text-sm transition-colors"
                                            >
                                                Editar
                                            </button>
                                        )}
                                        {canDeleteInModule(currentUser.role, 'payment_methods') && (
                                            <button
                                                onClick={() => handleRemove(method)}
                                                className="px-3 py-2 text-red-500 hover:bg-red-50 rounded-lg uppercase text-sm transition-colors"
                                            >
                                                Remover
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <PaymentMethodModal
                isOpen={showModal}
                editingMethod={editingMethod}
                onClose={() => setShowModal(false)}
                onSave={handleSave}
            />
        </div>
    );
}
