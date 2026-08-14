'use client';

import { useState, useEffect } from 'react';
import { User } from '@/types';
import { receiptsService } from '@/features/receipts/services/receipts.service';
import { formatDate } from '@/lib/utils/formatters';
import { FileText, CheckCircle, XCircle, Clock, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { PageShell, PageBar, PageScrollCard, PageScrollArea } from '@/components/layout/PageShell';

interface ReceiptsProps {
    currentUser: User;
}

const STATUS_LABELS: Record<string, { label: string; variant: BadgeVariant; icon: any }> = {
    pendente: { label: 'Pendente', variant: 'warning', icon: Clock },
    validado: { label: 'Validado', variant: 'success', icon: CheckCircle },
    rejeitado: { label: 'Rejeitado', variant: 'danger', icon: XCircle },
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
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
            </div>
        );
    }

    return (
        <PageShell>
            <PageBar className="flex items-center gap-3 mb-6">
                <FileText className="w-6 h-6 text-brand" />
                <h1 className="text-heading-xl text-black">Comprovantes</h1>
                <span className="text-body-md text-text-secondary">({total} total)</span>
            </PageBar>

            {total === 0 ? (
                <PageScrollArea className="text-center py-16 text-text-secondary">
                    <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>Nenhum comprovante encontrado</p>
                </PageScrollArea>
            ) : (
                <>
                    <PageScrollCard>
                        <table className="w-full text-body-md">
                            <thead>
                                <tr>
                                    <th className="th-sticky text-left px-4 py-3 text-text-secondary text-label-bold uppercase tracking-wider">Arquivo</th>
                                    <th className="th-sticky text-left px-4 py-3 text-text-secondary text-label-bold uppercase tracking-wider">Negociação</th>
                                    <th className="th-sticky text-left px-4 py-3 text-text-secondary text-label-bold uppercase tracking-wider">Data</th>
                                    <th className="th-sticky text-left px-4 py-3 text-text-secondary text-label-bold uppercase tracking-wider">Status</th>
                                    <th className="th-sticky text-right px-4 py-3 text-text-secondary text-label-bold uppercase tracking-wider">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-light-400">
                                {paginatedReceipts.map((receipt: any) => {
                                    const statusInfo = STATUS_LABELS[receipt.status] ?? { label: receipt.status, variant: 'default' as BadgeVariant, icon: Clock };
                                    const isPending = receipt.status === 'pendente';

                                    return (
                                        <tr key={receipt.id} className="hover:bg-light-200">
                                            <td className="px-4 py-3">
                                                <a
                                                    href={receipt.fileUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-brand hover:underline"
                                                >
                                                    {receipt.fileName}
                                                </a>
                                            </td>
                                            <td className="px-4 py-3 text-text-secondary font-mono text-caption">
                                                {receipt.negotiationId?.slice(0, 8)}...
                                            </td>
                                            <td className="px-4 py-3 text-text-secondary">
                                                {formatDate(receipt.uploadedAt)}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge variant={statusInfo.variant} icon={statusInfo.icon}>
                                                    {statusInfo.label}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                {isPending && (currentUser.role === 'admin' || currentUser.role === 'gestor') && (
                                                    <div className="flex gap-2 justify-end">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={updatingId === receipt.id}
                                                            onClick={() => handleUpdateStatus(receipt.id, 'validado')}
                                                            className="text-status-green border-status-green hover:bg-status-green/10"
                                                        >
                                                            <CheckCircle className="w-3 h-3 mr-1" />
                                                            Validar
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={updatingId === receipt.id}
                                                            onClick={() => handleUpdateStatus(receipt.id, 'rejeitado')}
                                                            className="text-status-red border-status-red hover:bg-status-red/10"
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
                    </PageScrollCard>

                    {totalPages > 1 && (
                        <PageBar className="flex items-center justify-between mt-4">
                            <p className="text-body-md text-text-secondary">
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
                        </PageBar>
                    )}
                </>
            )}
        </PageShell>
    );
}

