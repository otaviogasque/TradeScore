import { useState, useEffect, useMemo } from 'react';
import { Debtor, User, Negotiation, NegotiationInstallment, Receipt } from '@/types';
import { usersService } from '@/features/users/services/users.service';
import { auditService } from '@/features/audit/services/audit.service';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { debtorsService } from '@/features/debtors/services/debtors.service';
import { receiptsService } from '@/features/receipts/services/receipts.service';

export interface InstallmentStats {
    totalOriginal: number;
    totalPaid: number;
    totalPending: number;
    totalOverdue: number;
    pendingCount: number;
    paidCount: number;
    overdueCount: number;
    totalFees: number;
    totalFines: number;
}

interface ApiNote {
    id: string;
    content: string;
    createdAt: string;
    user: { id: string; name: string; role: string };
}

export function useDebtorDetail(debtor: Debtor, currentUser: User, onBack: () => void) {
    const [negotiations, setNegotiations] = useState<Negotiation[]>([]);
    const [localReceipts, setLocalReceipts] = useState<Receipt[]>([]);
    const [users, setUsersState] = useState<User[]>([]);
    const [apiNotes, setApiNotes] = useState<ApiNote[]>([]);
    const [lockInfo, setLockInfo] = useState<{ lockedById: string | null; lockedByName: string | null }>({ lockedById: null, lockedByName: null });
    const [approvingIds, setApprovingIds] = useState<Set<string>>(new Set());

    useEffect(() => {
        negotiationsService.list({ debtorId: debtor.id }).then(data => setNegotiations(data)).catch(() => {});
        negotiationsService.checkLock(debtor.id).then(data => setLockInfo(data)).catch(() => {});
        usersService.listAll().then(data => setUsersState(data)).catch(() => {});
        debtorsService.listNotes(debtor.id).then((data: ApiNote[]) => setApiNotes(data)).catch(() => {});
    }, [debtor.id]);

    const getDaysOverdue = (debtDate: string): number => {
        if (!debtDate) return 0;
        const today = new Date();
        const debt = new Date(debtDate);
        if (isNaN(debt.getTime())) return 0;
        return Math.ceil(Math.abs(today.getTime() - debt.getTime()) / (1000 * 60 * 60 * 24));
    };

    const installmentStats = useMemo((): InstallmentStats => {
        if (!debtor.installments || debtor.installments.length === 0) {
            return {
                totalOriginal: debtor.totalDebt,
                totalPaid: 0,
                totalPending: debtor.totalDebt,
                totalOverdue: 0,
                pendingCount: 0,
                paidCount: 0,
                overdueCount: 0,
                totalFees: 0,
                totalFines: 0,
            };
        }
        const paid = debtor.installments.filter(i => i.status === 'pago');
        const pending = debtor.installments.filter(i => i.status === 'pendente');
        const overdue = debtor.installments.filter(i => i.status === 'atrasado');
        return {
            totalOriginal: debtor.totalDebt,
            totalPaid: paid.reduce((sum, i) => sum + i.valor, 0),
            totalPending: pending.reduce((sum, i) => sum + i.valor, 0),
            totalOverdue: overdue.reduce((sum, i) => sum + i.valor, 0),
            pendingCount: pending.length,
            paidCount: paid.length,
            overdueCount: overdue.length,
            totalFees: debtor.installments.reduce((sum, i) => sum + i.juros, 0),
            totalFines: debtor.installments.reduce((sum, i) => sum + i.multa, 0),
        };
    }, [debtor.installments, debtor.totalDebt]);

    const minNegotiationValue = useMemo(() => {
        if (negotiations.length === 0) return debtor.totalDebt * 0.7;
        return Math.min(...negotiations.map(n => n.proposedAmount));
    }, [negotiations, debtor.totalDebt]);

    const currentDebt = useMemo(() => {
        const unpaid = debtor.installments?.filter(i => i.status !== 'pago') || [];
        return unpaid.reduce((sum, i) => sum + (i.valor || 0), 0);
    }, [debtor.installments]);

    const canMarkAsPaid = useMemo(() => {
        if (negotiations.length === 0) return installmentStats.totalPending === 0;
        return negotiations.every(n => (n.remainingBalance || n.proposedAmount) === 0);
    }, [negotiations, installmentStats]);

    const handleMarkAsPaid = async () => {
        if (!canMarkAsPaid) return;
        if (!confirm('Tem certeza que deseja marcar este aluno como adimplente?')) return;
        try {
            await debtorsService.update(debtor.id, { status: 'quitado' });
            auditService.create({
                action: 'Marcar como Adimplente',
                module: 'devedores',
                entityId: debtor.id,
                details: `Marcado como adimplente: ${debtor.name}`,
            });
            onBack();
        } catch {
            alert('Erro ao marcar como adimplente. Tente novamente.');
        }
    };

    const handleSaveNotes = async (newNote: string) => {
        try {
            const created: ApiNote = await debtorsService.createNote(debtor.id, newNote);
            setApiNotes(prev => [...prev, created]);
            auditService.create({
                action: 'Adicionar Nota',
                module: 'devedores',
                entityId: debtor.id,
                details: `Nota adicionada para: ${debtor.name}`,
            });
        } catch {
            alert('Erro ao salvar nota. Tente novamente.');
        }
    };

    const confirmUploadReceipt = async (
        installment: NegotiationInstallment,
        negotiationId: string,
        file: File,
        fileData: string,
    ) => {
        const localReceipt: Receipt = {
            id: `receipt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            negotiationId,
            debtorId: debtor.id,
            fileName: file.name,
            fileType: file.type,
            fileSize: file.size,
            fileData,
            uploadedBy: currentUser.name,
            uploadedAt: new Date().toISOString(),
            metadata: {
                installmentId: installment.id,
                amount: installment.valor,
                date: installment.dueDate || new Date().toISOString().split('T')[0],
            },
        };

        try {
            const apiReceipt = await receiptsService.create({
                negotiationId,
                fileUrl: fileData,
                fileName: file.name,
            });
            if (apiReceipt?.id) localReceipt.id = apiReceipt.id;
        } catch { /* keep local ID if API fails */ }

        setLocalReceipts(prev => [...prev, localReceipt]);
        setNegotiations(prev => prev.map(n => {
            if (n.id !== negotiationId) return n;
            return {
                ...n,
                negotiationInstallments: n.negotiationInstallments?.map((i: NegotiationInstallment) =>
                    i.id === installment.id ? { ...i, receiptId: localReceipt.id } : i
                ) || [],
            };
        }));

        auditService.create({
            action: 'Upload de Comprovante',
            module: 'comprovantes',
            entityId: debtor.id,
            details: `Comprovante anexado para ${debtor.name} - Parcela ${installment.numero}`,
        });
    };

    const handleViewReceipt = (receiptId: string): Receipt | null => {
        return localReceipts.find(r => r.id === receiptId) || null;
    };

    const handleManualApproval = async (installment: NegotiationInstallment, negotiationId: string) => {
        if (approvingIds.has(installment.id)) return;

        const negotiation = negotiations.find(n => n.id === negotiationId);
        if (!negotiation || !negotiation.negotiationInstallments) return;

        const updatedInstallments = negotiation.negotiationInstallments.map((inst: NegotiationInstallment) => {
            if (inst.id !== installment.id) return inst;
            return { ...inst, status: 'pago', paidAt: new Date().toISOString(), paymentMethod: 'Aprovação Manual' };
        });

        const amountRecovered = updatedInstallments
            .filter((i: NegotiationInstallment) => i.status === 'pago')
            .reduce((sum: number, i: NegotiationInstallment) => sum + i.valor, 0);
        const remainingBalance = negotiation.proposedAmount - amountRecovered;
        const allPaid = updatedInstallments.every((i: NegotiationInstallment) => i.status === 'pago');
        const newStatus = allPaid ? 'concluido' : negotiation.status;

        setApprovingIds(prev => new Set([...prev, installment.id]));

        setNegotiations(prev => prev.map(n => {
            if (n.id !== negotiationId) return n;
            return {
                ...n,
                negotiationInstallments: updatedInstallments,
                amountRecovered: Math.round(amountRecovered * 100) / 100,
                remainingBalance: Math.round(remainingBalance * 100) / 100,
                status: newStatus,
                updatedAt: new Date().toISOString(),
            };
        }));

        try {
            await negotiationsService.update(negotiationId, {
                amountRecovered: Math.round(amountRecovered * 100) / 100,
                remainingBalance: Math.round(remainingBalance * 100) / 100,
                status: newStatus,
            });
            if (allPaid) await debtorsService.update(debtor.id, { status: 'quitado' });
        } catch { /* optimistic update already applied */ }
        finally {
            setApprovingIds(prev => { const s = new Set(prev); s.delete(installment.id); return s; });
        }

        auditService.create({
            action: 'Aprovação Manual',
            module: 'negociações',
            entityId: debtor.id,
            details: `Parcela ${installment.numero} aprovada manualmente para ${debtor.name}`,
        });
    };

    const getRoleColor = (authorName: string) => {
        const user = users.find(u => u.name === authorName);
        const role = user?.role || 'operador';
        const roleColors: Record<string, { bg: string; text: string; border: string }> = {
            admin: { bg: '#FFFFFF', text: '#000000', border: '#3B82F6' },
            gerente: { bg: '#FFFFFF', text: '#000000', border: '#A855F7' },
            operador: { bg: '#FFFFFF', text: '#000000', border: '#EC4899' },
            financeiro: { bg: '#FFFFFF', text: '#000000', border: '#8B5CF6' },
        };
        return roleColors[role] || roleColors.operador;
    };

    const stickyNotes = apiNotes.map(n => ({
        id: n.id,
        userId: n.user.id,
        date: new Date(n.createdAt).toLocaleString('pt-BR'),
        author: n.user.name,
        content: n.content,
    }));

    const handleDeleteNote = async (noteId: string) => {
        try {
            await debtorsService.deleteNote(debtor.id, noteId);
            setApiNotes(prev => prev.filter(n => n.id !== noteId));
        } catch {
            alert('Erro ao deletar nota. Tente novamente.');
        }
    };

    return {
        negotiations,
        lockInfo,
        localReceipts,
        stickyNotes,
        installmentStats,
        minNegotiationValue,
        currentDebt,
        canMarkAsPaid,
        approvingIds,
        getDaysOverdue,
        handleMarkAsPaid,
        handleSaveNotes,
        handleDeleteNote,
        confirmUploadReceipt,
        handleViewReceipt,
        handleManualApproval,
        getRoleColor,
    };
}
