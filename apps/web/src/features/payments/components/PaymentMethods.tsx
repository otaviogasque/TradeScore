'use client';

import { useState } from 'react';
import { User, PaymentMethod, PaymentMethodType, PaymentMethodMethod } from '@/types';
import { getPaymentMethods, setPaymentMethods, addActivityLog } from '@/utils/storage';
import { canCreateInModule, canEditInModule } from '@/utils/permissions';
import { formatCurrency } from '@/utils/formatters';
import { Plus, Download, ArrowLeft, CheckCircle, XCircle, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { Button } from '@/components/ui/Button';

interface PaymentMethodsProps {
    currentUser: User;
}

export function PaymentMethods({ currentUser }: PaymentMethodsProps) {
    const [paymentMethods, setPaymentMethodsState] = useState<PaymentMethod[]>(getPaymentMethods());
    const [showModal, setShowModal] = useState(false);
    const [editingMethod, setEditingMethod] = useState<PaymentMethod | null>(null);

    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    const [formData, setFormData] = useState({
        name: '',
        enabled: true,
        maxInstallments: 1,
        minInstallmentValue: 1.0,
        type: 'manual' as PaymentMethodType,
        method: 'transferencia_bancaria' as PaymentMethodMethod,
        isInstantPayment: false,
        exclusiveToCountry: '',
        bankName: '',
        bankAccount: '',
        bankAgency: '',
        pixKey: '',
    });

    const handleCreate = () => {
        setEditingMethod(null);
        setFormData({
            name: '',
            enabled: true,
            maxInstallments: 1,
            minInstallmentValue: 1.0,
            type: 'manual',
            method: 'transferencia_bancaria',
            isInstantPayment: false,
            exclusiveToCountry: '',
            bankName: '',
            bankAccount: '',
            bankAgency: '',
            pixKey: '',
        });
        setShowModal(true);
    };

    const handleEdit = (method: PaymentMethod) => {
        setEditingMethod(method);
        setFormData({
            name: method.name,
            enabled: method.enabled,
            maxInstallments: method.maxInstallments,
            minInstallmentValue: method.minInstallmentValue,
            type: method.type,
            method: method.method as PaymentMethodMethod,
            isInstantPayment: method.isInstantPayment,
            exclusiveToCountry: method.exclusiveToCountry || '',
            bankName: method.bankName || '',
            bankAccount: method.bankAccount || '',
            bankAgency: method.bankAgency || '',
            pixKey: method.pixKey || '',
        });
        setShowModal(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (editingMethod) {
            const updatedMethods = paymentMethods.map(m =>
                m.id === editingMethod.id
                    ? {
                        ...m,
                        name: formData.name,
                        enabled: formData.enabled,
                        maxInstallments: formData.maxInstallments,
                        minInstallmentValue: formData.minInstallmentValue,
                        type: formData.type,
                        method: formData.method,
                        isInstantPayment: formData.isInstantPayment,
                        exclusiveToCountry: formData.exclusiveToCountry || undefined,
                        bankName: formData.bankName || undefined,
                        bankAccount: formData.bankAccount || undefined,
                        bankAgency: formData.bankAgency || undefined,
                        pixKey: formData.pixKey || undefined,
                        updatedAt: new Date().toISOString(),
                    }
                    : m
            );
            setPaymentMethods(updatedMethods);
            setPaymentMethodsState(updatedMethods);

            addActivityLog({
                userId: currentUser.id,
                userName: currentUser.name,
                action: 'Editar',
                module: 'formas-pagamento',
                entityId: editingMethod.id,
                details: `Editada forma de pagamento: ${formData.name}`,
            });
        } else {
            const newMethod: PaymentMethod = {
                id: `payment_method_${Date.now()}`,
                name: formData.name,
                enabled: formData.enabled,
                maxInstallments: formData.maxInstallments,
                minInstallmentValue: formData.minInstallmentValue,
                type: formData.type,
                method: formData.method,
                isInstantPayment: formData.isInstantPayment,
                exclusiveToCountry: formData.exclusiveToCountry || undefined,
                bankName: formData.bankName || undefined,
                bankAccount: formData.bankAccount || undefined,
                bankAgency: formData.bankAgency || undefined,
                pixKey: formData.pixKey || undefined,
                createdBy: currentUser.id,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            };
            const updatedMethods = [...paymentMethods, newMethod];
            setPaymentMethods(updatedMethods);
            setPaymentMethodsState(updatedMethods);

            addActivityLog({
                userId: currentUser.id,
                userName: currentUser.name,
                action: 'Criar',
                module: 'formas-pagamento',
                entityId: newMethod.id,
                details: `Criada forma de pagamento: ${newMethod.name}`,
            });
        }

        setShowModal(false);
    };

    const getMethodLabel = (method: PaymentMethodMethod): string => {
        const labels: Record<PaymentMethodMethod, string> = {
            transferencia_bancaria: 'Transferência Bancária',
            boleto: 'Boleto',
            cartao_credito: 'Cartão de Crédito',
            pix: 'PIX',
            outro: 'Outro',
        };
        return labels[method];
    };

    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentItems = paymentMethods.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(paymentMethods.length / itemsPerPage);

    const handlePageChange = (pageNumber: number) => {
        setCurrentPage(pageNumber);
    };

    return (
        <div className="p-8 bg-gray-50 min-h-screen">
            {/* Header */}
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

            {/* Pagination Info and Controls */}
            <div className="mb-4 flex items-center justify-between">
                <p className="text-gray-600">
                    Exibindo <span className="font-semibold text-gray-900">{currentItems.length}</span> de <span className="font-semibold text-gray-900">{paymentMethods.length}</span> resultado(s)
                </p>

                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <label className="text-gray-600 text-sm">Itens por página:</label>
                        <select
                            value={itemsPerPage}
                            onChange={(e) => {
                                setItemsPerPage(Number(e.target.value));
                                setCurrentPage(1);
                            }}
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
                                        className={`px-4 py-2 border rounded-md ${currentPage === pageNum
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

            {/* Payment Methods Table */}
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
                                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm ${method.enabled
                                        ? 'bg-green-100 text-green-800'
                                        : 'bg-gray-100 text-gray-800'
                                        }`}>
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
                                    {canEditInModule(currentUser.role, 'payment_methods') && (
                                        <button
                                            onClick={() => handleEdit(method)}
                                            className="px-3 py-2 text-[#0066ff] hover:bg-blue-50 rounded-lg uppercase text-sm transition-colors"
                                        >
                                            Editar
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Create/Edit Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                        <div className="p-6">
                            <h2 className="text-gray-900 mb-6">
                                {editingMethod ? 'Editar forma de pagamento' : 'Criar forma de pagamento'}
                            </h2>

                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <FloatingLabelSelect
                                        label="Tipo"
                                        value={formData.type}
                                        onChange={(e) => setFormData({ ...formData, type: e.target.value as PaymentMethodType })}
                                        required
                                    >
                                        <option value="manual">Manual</option>
                                        <option value="automatico">Automático</option>
                                    </FloatingLabelSelect>

                                    <FloatingLabelSelect
                                        label="Método"
                                        value={formData.method}
                                        onChange={(e) => setFormData({ ...formData, method: e.target.value as PaymentMethodMethod })}
                                        required
                                    >
                                        <option value="transferencia_bancaria">Transferência Bancária</option>
                                        <option value="boleto">Boleto</option>
                                        <option value="cartao_credito">Cartão de Crédito</option>
                                        <option value="pix">PIX</option>
                                        <option value="outro">Outro</option>
                                    </FloatingLabelSelect>
                                </div>

                                <FloatingLabelInput
                                    label="Nome"
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    required
                                />

                                <div className="space-y-3">
                                    <label className="flex items-center gap-3 cursor-pointer">
                                        <div className="relative">
                                            <input
                                                type="checkbox"
                                                checked={formData.enabled}
                                                onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                                                className="sr-only peer"
                                            />
                                            <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0066ff]"></div>
                                        </div>
                                        <span className="text-gray-700 text-sm">Habilitado?</span>
                                    </label>

                                    <label className="flex items-center gap-3 cursor-pointer">
                                        <div className="relative">
                                            <input
                                                type="checkbox"
                                                checked={formData.isInstantPayment}
                                                onChange={(e) => setFormData({ ...formData, isInstantPayment: e.target.checked })}
                                                className="sr-only peer"
                                            />
                                            <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0066ff]"></div>
                                        </div>
                                        <span className="text-gray-700 text-sm">À vista?</span>
                                    </label>
                                </div>

                                <FloatingLabelSelect
                                    label="Exclusivo para este País"
                                    value={formData.exclusiveToCountry}
                                    onChange={(e) => setFormData({ ...formData, exclusiveToCountry: e.target.value })}
                                >
                                    <option value=""></option>
                                    <option value="Angola">Angola</option>
                                    <option value="Brasil">Brasil</option>
                                    <option value="Portugal">Portugal</option>
                                    <option value="Moçambique">Moçambique</option>
                                </FloatingLabelSelect>

                                <FloatingLabelInput
                                    label="Banco"
                                    type="text"
                                    value={formData.bankName}
                                    onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                                />

                                <div className="grid grid-cols-2 gap-4">
                                    <FloatingLabelInput
                                        label="Conta do Banco"
                                        type="text"
                                        value={formData.bankAccount}
                                        onChange={(e) => setFormData({ ...formData, bankAccount: e.target.value })}
                                        placeholder="IBAN AO06005100003432974315148"
                                    />
                                    <FloatingLabelInput
                                        label="Ag. Banco"
                                        type="text"
                                        value={formData.bankAgency}
                                        onChange={(e) => setFormData({ ...formData, bankAgency: e.target.value })}
                                        placeholder="NIB 0051000034329743151485"
                                    />
                                </div>

                                <FloatingLabelInput
                                    label="Chave PIX do Banco"
                                    type="text"
                                    value={formData.pixKey}
                                    onChange={(e) => setFormData({ ...formData, pixKey: e.target.value })}
                                />

                                <div className="flex gap-3 justify-end pt-4 border-t">
                                    <Button type="button" variant="outline" icon={X} onClick={() => setShowModal(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="primary" icon={Download}>
                                        Salvar
                                    </Button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}