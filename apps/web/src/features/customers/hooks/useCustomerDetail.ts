import { useState, useEffect, useMemo } from 'react';
import { Customer, FinancialTitle } from '@/features/customers/types/customer.types';
import { User, Negotiation } from '@/types';
import { usersService } from '@/features/users/services/users.service';
import { auditService } from '@/features/audit/services/audit.service';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { customersService } from '@/features/customers/services/customers.service';
import { financialTitlesService, CreateFinancialTitlePayload, UpdateFinancialTitlePayload } from '@/features/customers/services/financial-titles.service';
import { receiptsService } from '@/features/receipts/services/receipts.service';

export interface InstallmentStats {
    totalOpen: number;
    totalPaid: number;
    totalPending: number;
    totalOverdue: number;
    pendingCount: number;
    paidCount: number;
    overdueCount: number;
}

interface ApiNote {
    id: string;
    content: string;
    createdAt: string;
    user: { id: string; name: string; role: string };
}

interface LocalReceipt {
    id: string;
    negotiationId: string;
    fileName: string;
    fileType: string;
    fileData: string;
    uploadedBy: string;
    uploadedAt: string;
}

export function useCustomerDetail(customer: Customer, currentUser: User, onBack: () => void) {
    const [negotiations, setNegotiations] = useState<Negotiation[]>([]);
    const [titles, setTitles] = useState<FinancialTitle[]>([]);
    const [localReceipts, setLocalReceipts] = useState<LocalReceipt[]>([]);
    const [users, setUsersState] = useState<User[]>([]);
    const [apiNotes, setApiNotes] = useState<ApiNote[]>([]);
    const [lockInfo, setLockInfo] = useState<{ lockedById: string | null; lockedByName: string | null }>({ lockedById: null, lockedByName: null });
    const [approvingIds, setApprovingIds] = useState<Set<string>>(new Set());

    useEffect(() => {
        negotiationsService.list({ customerId: customer.id }).then((data: Negotiation[]) => setNegotiations(data)).catch(() => {});
        negotiationsService.checkLock(customer.id).then(data => setLockInfo(data)).catch(() => {});
        usersService.listAll().then(data => setUsersState(data)).catch(() => {});
        customersService.listNotes(customer.id).then((data: ApiNote[]) => setApiNotes(data)).catch(() => {});
        financialTitlesService.listByCustomer(customer.id).then((data: FinancialTitle[]) => setTitles(data)).catch(() => {});
    }, [customer.id]);

    const getDaysOverdue = (dueDate: string | null): number => {
        if (!dueDate) return 0;
        const today = new Date();
        const due = new Date(dueDate);
        if (isNaN(due.getTime())) return 0;
        return Math.ceil(Math.abs(today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
    };

    // Única fonte de cálculo das estatísticas de parcelas do cliente — antes
    // essa fórmula estava duplicada em vários lugares do app.
    const installmentStats = useMemo((): InstallmentStats => {
        const installments = titles.flatMap(t => t.installments ?? []);
        const paid = installments.filter(i => i.status === 'PAID');
        const pending = installments.filter(i => i.status === 'PENDING');
        const overdue = installments.filter(i => i.status === 'OVERDUE');
        return {
            totalOpen: customer.openAmount,
            totalPaid: paid.reduce((sum, i) => sum + (i.amount || 0), 0),
            totalPending: pending.reduce((sum, i) => sum + (i.amount || 0), 0),
            totalOverdue: overdue.reduce((sum, i) => sum + (i.amount || 0), 0),
            pendingCount: pending.length,
            paidCount: paid.length,
            overdueCount: overdue.length,
        };
    }, [titles, customer.openAmount]);

    const minNegotiationValue = useMemo(() => {
        const proposed = negotiations
            .map(n => n.proposedAmount)
            .filter((v): v is number => v != null);
        if (proposed.length === 0) return customer.openAmount * 0.7;
        return Math.min(...proposed);
    }, [negotiations, customer.openAmount]);

    // O valor em aberto já vem calculado do backend (agregado de leitura do
    // módulo customers) — não recalcular a partir das installments aqui.
    const currentDebt = customer.openAmount;

    const handleSaveNotes = async (newNote: string) => {
        try {
            const created: ApiNote = await customersService.createNote(customer.id, newNote);
            setApiNotes(prev => [...prev, created]);
            auditService.create({
                action: 'Adicionar Nota',
                module: 'devedores',
                entityId: customer.id,
                details: `Nota adicionada para: ${customer.name}`,
            });
        } catch {
            alert('Erro ao salvar nota. Tente novamente.');
        }
    };

    const confirmUploadReceipt = async (negotiationId: string, file: File, fileData: string) => {
        const localReceipt: LocalReceipt = {
            id: `receipt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            negotiationId,
            fileName: file.name,
            fileType: file.type,
            fileData,
            uploadedBy: currentUser.name,
            uploadedAt: new Date().toISOString(),
        };

        try {
            const apiReceipt = await receiptsService.create({
                negotiationId,
                fileUrl: fileData,
                fileName: file.name,
            });
            if (apiReceipt?.id) localReceipt.id = apiReceipt.id;
        } catch { /* mantém o id local se a API falhar */ }

        setLocalReceipts(prev => [...prev, localReceipt]);

        auditService.create({
            action: 'Upload de Comprovante',
            module: 'comprovantes',
            entityId: customer.id,
            details: `Comprovante anexado para ${customer.name}`,
        });
    };

    const handleViewReceipt = (receiptId: string): LocalReceipt | null => {
        return localReceipts.find(r => r.id === receiptId) || null;
    };

    // Simplificado ao nível da negociação: o backend ainda não implementa o
    // vínculo Negotiation<->Installment (negotiation_installments), então a
    // aprovação manual passa a marcar a negociação inteira como recuperada,
    // em vez de uma parcela específica.
    const handleManualApproval = async (negotiationId: string) => {
        if (approvingIds.has(negotiationId)) return;
        const negotiation = negotiations.find(n => n.id === negotiationId);
        if (!negotiation) return;

        setApprovingIds(prev => new Set([...prev, negotiationId]));

        const amountRecovered = negotiation.proposedAmount;
        const remainingBalance = 0;

        setNegotiations(prev => prev.map(n => n.id === negotiationId
            ? { ...n, amountRecovered, remainingBalance, status: 'concluido' }
            : n));

        try {
            await negotiationsService.update(negotiationId, {
                amountRecovered,
                remainingBalance,
                status: 'concluido',
            });
            auditService.create({
                action: 'Aprovação Manual',
                module: 'negociações',
                entityId: customer.id,
                details: `Negociação aprovada manualmente para ${customer.name}`,
            });
        } catch { /* atualização otimista já aplicada */ }
        finally {
            setApprovingIds(prev => { const s = new Set(prev); s.delete(negotiationId); return s; });
        }
    };

    // Arquivar só tira a negociação da listagem padrão — o backend só permite
    // pra negociações em status terminal (concluída/cancelada).
    const handleArchiveNegotiation = async (negotiationId: string) => {
        const negotiation = negotiations.find(n => n.id === negotiationId);
        if (!negotiation) return;

        setNegotiations(prev => prev.filter(n => n.id !== negotiationId));

        try {
            await negotiationsService.archive(negotiationId);
            auditService.create({
                action: 'Arquivar Negociação',
                module: 'negociações',
                entityId: customer.id,
                details: `Negociação arquivada para ${customer.name}`,
            });
        } catch {
            // reverte a remoção otimista se o backend rejeitar (ex: status não-terminal)
            setNegotiations(prev => [...prev, negotiation]);
            alert('Não foi possível arquivar a negociação. Tente novamente.');
        }
    };

    const handleCreateFinancialTitle = async (payload: Omit<CreateFinancialTitlePayload, 'customerId'>): Promise<boolean> => {
        try {
            const created: FinancialTitle = await financialTitlesService.create({ ...payload, customerId: customer.id });
            setTitles(prev => [created, ...prev]);
            auditService.create({
                action: 'Criar Dívida',
                module: 'devedores',
                entityId: customer.id,
                details: `Novo título financeiro criado para ${customer.name} (${payload.totalInstallments}x, total ${payload.totalAmount ?? '-'}).`,
            });
            return true;
        } catch {
            alert('Erro ao criar dívida. Tente novamente.');
            return false;
        }
    };

    const handleUpdateFinancialTitle = async (id: string, payload: UpdateFinancialTitlePayload): Promise<boolean> => {
        try {
            const updated: FinancialTitle = await financialTitlesService.update(id, payload);
            setTitles(prev => prev.map(t => (t.id === id ? updated : t)));
            auditService.create({
                action: 'Editar Dívida',
                module: 'devedores',
                entityId: id,
                details: `Título financeiro #${id.slice(0, 8)} editado para ${customer.name}.`,
            });
            return true;
        } catch {
            alert('Erro ao editar dívida. Tente novamente.');
            return false;
        }
    };

    const handleDeleteFinancialTitle = async (id: string) => {
        if (!window.confirm('Excluir esta dívida? Ela sai da lista, mas pode ser restaurada depois.')) return;
        try {
            await financialTitlesService.remove(id);
            setTitles(prev => prev.filter(t => t.id !== id));
            auditService.create({
                action: 'Excluir Dívida',
                module: 'devedores',
                entityId: id,
                details: `Título financeiro #${id.slice(0, 8)} excluído para ${customer.name}.`,
            });
        } catch {
            alert('Erro ao excluir dívida. Tente novamente.');
        }
    };

    const handleRestoreFinancialTitle = async (id: string): Promise<boolean> => {
        try {
            const restored: FinancialTitle = await financialTitlesService.restore(id);
            setTitles(prev => [restored, ...prev]);
            auditService.create({
                action: 'Restaurar Dívida',
                module: 'devedores',
                entityId: id,
                details: `Título financeiro #${id.slice(0, 8)} restaurado para ${customer.name}.`,
            });
            return true;
        } catch {
            alert('Erro ao restaurar dívida. Tente novamente.');
            return false;
        }
    };

    const getRoleColor = (authorName: string) => {
        const user = users.find(u => u.name === authorName);
        const role = user?.role || 'operador';
        const roleColors: Record<string, { bg: string; text: string; border: string }> = {
            admin: { bg: '#FFFFFF', text: '#000000', border: '#3B82F6' },
            gestor: { bg: '#FFFFFF', text: '#000000', border: '#A855F7' },
            operador: { bg: '#FFFFFF', text: '#000000', border: '#EC4899' },
            dev: { bg: '#FFFFFF', text: '#000000', border: '#8B5CF6' },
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
            await customersService.deleteNote(customer.id, noteId);
            setApiNotes(prev => prev.filter(n => n.id !== noteId));
        } catch {
            alert('Erro ao deletar nota. Tente novamente.');
        }
    };

    return {
        negotiations,
        titles,
        lockInfo,
        localReceipts,
        stickyNotes,
        installmentStats,
        minNegotiationValue,
        currentDebt,
        approvingIds,
        getDaysOverdue,
        handleSaveNotes,
        handleDeleteNote,
        confirmUploadReceipt,
        handleViewReceipt,
        handleManualApproval,
        handleArchiveNegotiation,
        handleCreateFinancialTitle,
        handleUpdateFinancialTitle,
        handleDeleteFinancialTitle,
        handleRestoreFinancialTitle,
        getRoleColor,
    };
}
