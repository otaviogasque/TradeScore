'use client';

import { useState, useEffect } from 'react';
import { User } from '@/types';
import { receiptsService } from '@/features/receipts/services/receipts.service';
import { formatDate } from '@/lib/utils/formatters';
import { FileText, CheckCircle, XCircle, Clock, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface ReceiptsProps {
    currentUser: User;
}

const STATUS_LABELS: Record<string, { label: string; color: string; icon: any }> = {
    pendente: { label: 'Pendente', color: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]', icon: Clock },
    validado: { label: 'Validado', color: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]', icon: CheckCircle },
    rejeitado: { label: 'Rejeitado', color: 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]', icon: XCircle },
};

export function Receipts({ currentUser }: ReceiptsProps) {
    const [receipts, setReceipts] = useState<any[]>([]);
    const [total, setTotal] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(25);
    const [updatingId, setUpdatingId] = useState<string | null>(null);

    const fetchReceipts = async () => {
        setIsLoading(true);
        try {
            // Paginação de servidor — antes baixava a tabela inteira e fatiava no
            // navegador (ver receiptsService.listPaged).
            const res = await receiptsService.listPaged({ page: currentPage, limit: itemsPerPage });
            setReceipts(Array.isArray(res) ? res : (res?.data ?? []));
            setTotal(Array.isArray(res) ? res.length : (res?.total ?? 0));
        } catch {
            setReceipts([]);
            setTotal(0);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchReceipts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentPage]);

    const handleUpdateStatus = async (id: string, status: string) => {
        setUpdatingId(id);
        try {
            await receiptsService.updateStatus(id, status);
            await fetchReceipts();
        } finally {
            setUpdatingId(null);
        }
    };

    const totalPages = Math.ceil(total / itemsPerPage) || 1;
    const paginatedReceipts = receipts;

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
        );
    }

    return (
        <div className="p-6">
            <div className="flex items-center gap-3 mb-6">
                <FileText className="w-6 h-6 text-blue-600" />
                <h1 className="text-[28px] md:text-[36px] font-bold text-black">Comprovantes</h1>
                <span className="text-sm text-gray-400">({total} total)</span>
            </div>

            {total === 0 ? (
                <div className="text-center py-16 text-gray-400">
                    <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>Nenhum comprovante encontrado</p>
                </div>
            ) : (
                <>
                    <div className="bg-white rounded-lg border-2 border-gray-300 overflow-hidden">
                        <table className="w-full text-sm">
                            <thead className="bg-white border-b border-gray-200">
                                <tr>
                                    <th className="text-left px-4 py-3 text-[#808080] text-[10px] font-bold uppercase tracking-wider">Arquivo</th>
                                    <th className="text-left px-4 py-3 text-[#808080] text-[10px] font-bold uppercase tracking-wider">Negociação</th>
                                    <th className="text-left px-4 py-3 text-[#808080] text-[10px] font-bold uppercase tracking-wider">Data</th>
                                    <th className="text-left px-4 py-3 text-[#808080] text-[10px] font-bold uppercase tracking-wider">Status</th>
                                    <th className="text-right px-4 py-3 text-[#808080] text-[10px] font-bold uppercase tracking-wider">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {paginatedReceipts.map((receipt: any) => {
                                    const statusInfo = STATUS_LABELS[receipt.status] ?? { label: receipt.status, color: 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]', icon: Clock };
                                    const StatusIcon = statusInfo.icon;
                                    const isPending = receipt.status === 'pendente';

                                    return (
                                        <tr key={receipt.id} className="hover:bg-gray-50">
                                            <td className="px-4 py-3">
                                                <a
                                                    href={receipt.fileUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-blue-600 hover:underline font-medium"
                                                >
                                                    {receipt.fileName}
                                                </a>
                                            </td>
                                            <td className="px-4 py-3 text-gray-500 font-mono text-xs">
                                                {receipt.negotiationId?.slice(0, 8)}...
                                            </td>
                                            <td className="px-4 py-3 text-gray-500">
                                                {formatDate(receipt.uploadedAt)}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className={`inline-flex items-center gap-1 whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal ${statusInfo.color}`}>
                                                    <StatusIcon className="w-3 h-3" />
                                                    {statusInfo.label}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                {isPending && (currentUser.role === 'admin' || currentUser.role === 'gestor') && (
                                                    <div className="flex gap-2 justify-end">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={updatingId === receipt.id}
                                                            onClick={() => handleUpdateStatus(receipt.id, 'validado')}
                                                            className="text-green-600 border-green-300 hover:bg-green-50"
                                                        >
                                                            <CheckCircle className="w-3 h-3 mr-1" />
                                                            Validar
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={updatingId === receipt.id}
                                                            onClick={() => handleUpdateStatus(receipt.id, 'rejeitado')}
                                                            className="text-red-600 border-red-300 hover:bg-red-50"
                                                        >
                                                            <XCircle className="w-3 h-3 mr-1" />
                                                            Rejeitar
                                                        </Button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {totalPages > 1 && (
                        <div className="flex items-center justify-between mt-4">
                            <p className="text-sm text-gray-500">
                                {(currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, total)} de {total}
                            </p>
                            <div className="flex gap-2">
                                <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => p - 1)} disabled={currentPage === 1}>
                                    <ChevronLeft className="w-4 h-4" />
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => p + 1)} disabled={currentPage === totalPages}>
                                    <ChevronRight className="w-4 h-4" />
                                </Button>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

