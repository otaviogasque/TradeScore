import { useState, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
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
    notes?: string | null;
    // pendente | validado | rejeitado. Só comprovante validado libera a
    // aprovação manual (regra do backend, ManualApprovalNegotiationUseCase).
    status?: string;
}

export function useCustomerDetail(
    customer: Customer,
    currentUser: User,
    onBack: () => void,
    // Avisa a tela de cima quando o cliente muda por aqui (hoje: blacklist), pra
    // ela atualizar a linha da lista sem recarregar tudo.
    onCustomerChanged?: (customer: Customer) => void,
) {
    const [negotiations, setNegotiations] = useState<Negotiation[]>([]);
    const [titles, setTitles] = useState<FinancialTitle[]>([]);
    // Comprovantes enviados nesta sessão (ainda podem não ter voltado do backend)…
    const [sessionReceipts, setSessionReceipts] = useState<LocalReceipt[]>([]);
    // …e os já persistidos, carregados do backend ao abrir a tela.
    const [apiReceipts, setApiReceipts] = useState<any[]>([]);
    const [users, setUsersState] = useState<User[]>([]);
    const [apiNotes, setApiNotes] = useState<ApiNote[]>([]);
    const [lockInfo, setLockInfo] = useState<{ lockedById: string | null; lockedByName: string | null }>({ lockedById: null, lockedByName: null });
    const [approvingIds, setApprovingIds] = useState<Set<string>>(new Set());
    // Flags de carregamento: sem elas os cards de resumo renderizavam com valores
    // provisórios (títulos vazios / fallback de negociação) e "corrigiam" sozinhos
    // ~0.5s depois, quando as chamadas assíncronas retornavam.
    const [titlesLoaded, setTitlesLoaded] = useState(false);
    const [negotiationsLoaded, setNegotiationsLoaded] = useState(false);
    // O cliente chega desta tela pela LINHA DA LISTA, que não traz os campos
    // calculados só no detalhe (lastChargeAt) nem o nome de quem marcou a
    // blacklist. Buscar GET /customers/:id ao abrir resolve os dois e ainda
    // atualiza o registro caso a lista esteja velha.
    const [detail, setDetail] = useState<Customer | null>(null);
    const [blacklistSaving, setBlacklistSaving] = useState(false);

    useEffect(() => {
        setTitlesLoaded(false);
        setNegotiationsLoaded(false);
        setApiReceipts([]);
        setSessionReceipts([]);
        negotiationsService.list({ customerId: customer.id })
            .then((data: Negotiation[]) => {
                setNegotiations(data);
                // Carrega os comprovantes já persistidos de cada negociação — sem
                // isso a UI mostrava "Upload" mesmo com comprovante salvo e o
                // botão de aprovação manual ficava indevidamente bloqueado.
                Promise.all(
                    data.map(n => receiptsService.list({ negotiationId: n.id }).catch(() => [])),
                ).then(lists => setApiReceipts(lists.flat()));
            })
            .catch(() => {})
            .finally(() => setNegotiationsLoaded(true));
        negotiationsService.checkLock(customer.id).then(data => setLockInfo(data)).catch(() => {});
        // GET /users é 403 para o operador (permissão view_users) — chamar era
        // gastar uma requisição para receber uma recusa garantida. A lista só serve
        // para resolver o nome de quem enviou cada comprovante; sem ela aparece
        // "Usuário", que é o que já acontecia na prática na carteira do operador.
        if (currentUser.role !== 'operador') {
            usersService.listAll().then(data => setUsersState(data)).catch(() => {});
        }
        setDetail(null);
        customersService.get(customer.id).then((data: Customer) => setDetail(data)).catch(() => {});
        customersService.listNotes(customer.id).then((data: ApiNote[]) => setApiNotes(data)).catch(() => {});
        financialTitlesService.listByCustomer(customer.id).then((data: FinancialTitle[]) => setTitles(data)).catch(() => {}).finally(() => setTitlesLoaded(true));
    }, [customer.id]);

    // Comprovantes exibidos = persistidos (backend) + enviados nesta sessão que
    // ainda não apareceram na listagem do backend (dedupe por id).
    const localReceipts = useMemo<LocalReceipt[]>(() => {
        const fromApi: LocalReceipt[] = apiReceipts.map((r: any) => ({
            id: r.id,
            negotiationId: r.negotiationId,
            fileName: r.fileName,
            fileType: r.mimeType ?? '',
            fileData: r.fileUrl,
            uploadedBy: users.find(u => u.id === r.uploadedById)?.name ?? 'Usuário',
            uploadedAt: r.uploadedAt,
            notes: r.notes ?? null,
            status: r.status,
        }));
        const apiIds = new Set(fromApi.map(r => r.id));
        const sessionOnly = sessionReceipts.filter(r => !apiIds.has(r.id));
        return [...fromApi, ...sessionOnly];
    }, [apiReceipts, sessionReceipts, users]);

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

    // Estado de blacklist exibido: o detalhe recém-buscado tem prioridade sobre a
    // linha da lista, que pode estar velha.
    const blacklist = useMemo(() => {
        const fonte = detail ?? customer;
        if (!fonte.blacklistedAt) return null;
        return {
            at: fonte.blacklistedAt,
            reason: fonte.blacklistReason,
            byName: fonte.blacklistedBy?.name ?? null,
        };
    }, [detail, customer]);

    const lastChargeAt = detail?.lastChargeAt ?? null;
    // Só depois do GET é que se sabe se não há cobrança ou se ainda está carregando —
    // sem isso a tela mostrava "Nenhuma" por um instante para quem já foi cobrado.
    const lastChargeLoaded = detail !== null;

    const handleAddToBlacklist = async (reason: string) => {
        setBlacklistSaving(true);
        try {
            const updated: Customer = await customersService.addToBlacklist(customer.id, reason);
            // Mescla em cima do detalhe atual: a resposta da rota de blacklist é o
            // cliente sem lastChargeAt (esse campo só o GET /customers/:id calcula).
            // Substituir direto apagaria a "Data Última Cobrança" da tela.
            setDetail(prev => (prev ? { ...prev, ...updated } : updated));
            auditService.create({
                action: 'Atualização',
                module: 'devedores',
                entityId: customer.id,
                details: `${customer.name} adicionado à blacklist. Motivo: ${reason}`,
            });
            toast.success('Cliente adicionado à blacklist. Negociação e cobrança bloqueadas.');
            onCustomerChanged?.(updated);
            return true;
        } catch (err: unknown) {
            // Mensagem do backend quando existe (ex.: "Cliente já está na
            // blacklist") — é mais precisa que um texto genérico.
            toast.error(err instanceof Error ? err.message : 'Erro ao adicionar à blacklist. Tente novamente.');
            return false;
        } finally {
            setBlacklistSaving(false);
        }
    };

    const handleRemoveFromBlacklist = async () => {
        setBlacklistSaving(true);
        try {
            const updated: Customer = await customersService.removeFromBlacklist(customer.id);
            // Mescla em cima do detalhe atual: a resposta da rota de blacklist é o
            // cliente sem lastChargeAt (esse campo só o GET /customers/:id calcula).
            // Substituir direto apagaria a "Data Última Cobrança" da tela.
            setDetail(prev => (prev ? { ...prev, ...updated } : updated));
            auditService.create({
                action: 'Atualização',
                module: 'devedores',
                entityId: customer.id,
                details: `${customer.name} removido da blacklist`,
            });
            toast.success('Cliente removido da blacklist.');
            onCustomerChanged?.(updated);
            return true;
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Erro ao remover da blacklist. Tente novamente.');
            return false;
        } finally {
            setBlacklistSaving(false);
        }
    };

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
            toast.error('Erro ao salvar nota. Tente novamente.');
        }
    };

    const confirmUploadReceipt = async (negotiationId: string, file: File, fileData: string, notes?: string) => {
        const localReceipt: LocalReceipt = {
            id: `receipt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            negotiationId,
            fileName: file.name,
            fileType: file.type,
            fileData,
            uploadedBy: currentUser.name,
            uploadedAt: new Date().toISOString(),
            notes: notes ?? null,
            // Recém-enviado: ainda falta a liderança validar.
            status: 'pendente',
        };

        try {
            const apiReceipt = await receiptsService.create({
                negotiationId,
                fileUrl: fileData,
                fileName: file.name,
                notes,
            });
            if (apiReceipt?.id) localReceipt.id = apiReceipt.id;
        } catch (err) {
            // Recusado = não existe. Antes o comprovante entrava na lista da sessão e
            // na auditoria ("Upload de Comprovante") mesmo recusado, e parecia
            // enviado. Com a validação de arquivo (extensão, tamanho, conteúdo), a
            // recusa é comum o bastante para isso enganar — então para aqui, com o
            // motivo que o servidor deu.
            toast.error(err instanceof Error && err.message ? err.message : 'Erro ao enviar comprovante. Tente novamente.');
            return;
        }

        setSessionReceipts(prev => [...prev, localReceipt]);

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

    // A baixa de fato (parcelas cobertas + amountRecovered/remainingBalance) roda
    // no backend (ver ManualApprovalNegotiationUseCase) — aqui só refletimos o
    // resultado que ele devolve.
    const handleManualApproval = async (negotiationId: string) => {
        if (approvingIds.has(negotiationId)) return;
        const previous = negotiations.find(n => n.id === negotiationId);
        if (!previous) return;

        setApprovingIds(prev => new Set([...prev, negotiationId]));
        // Sem atualização otimista para "concluído": em acordo parcelado a
        // aprovação registra só a entrada e a negociação fica "acordado"
        // (manualApprovalMode no backend, 07/12/2026). Quem diz o resultado é
        // a resposta.

        try {
            const updated = await negotiationsService.manualApprove(negotiationId);
            setNegotiations(prev => prev.map(n => n.id === negotiationId ? updated : n));
            toast.success(updated.status === 'concluido'
                ? 'Negociação concluída. As cobranças em aberto dela foram canceladas.'
                : 'Entrada registrada. O acordo segue em andamento e as demais parcelas são baixadas pelas próprias cobranças.');
            auditService.create({
                action: 'Aprovação Manual',
                module: 'negociações',
                entityId: customer.id,
                details: `Negociação aprovada manualmente para ${customer.name}`,
            });
        } catch (err) {
            // E avisa: antes a reversão era silenciosa, então a linha piscava
            // "concluído", voltava ao estado anterior e nada explicava o motivo —
            // exatamente o que acontecia com o operador, que não tem essa permissão.
            toast.error(err instanceof Error ? err.message : 'Não foi possível aprovar a negociação. Tente novamente.');
        } finally {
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
            toast.error('Não foi possível arquivar a negociação. Tente novamente.');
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
        } catch (err) {
            // Toast (padrão do sistema) com a mensagem real já traduzida pelo
            // interceptor — antes era um alert genérico que não explicava a causa.
            toast.error(err instanceof Error ? err.message : 'Erro ao criar dívida. Tente novamente.');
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
            toast.error('Erro ao editar dívida. Tente novamente.');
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
            toast.error('Erro ao excluir dívida. Tente novamente.');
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
            toast.error('Erro ao restaurar dívida. Tente novamente.');
            return false;
        }
    };

    // A nota já traz o papel do autor (ApiNote.user.role) — antes isso era
    // resolvido procurando o nome em `users`, que exige GET /users e é 403 para o
    // operador. O efeito visível era toda nota antiga saindo com a cor de
    // "operador" na carteira dele, independente de quem escreveu.
    //
    // O papel vem cru do banco, em maiúsculas (ADMIN/MANAGER/OPERATOR/DEV), então
    // precisa ser traduzido para as chaves usadas em roleColors abaixo.
    const roleByAuthor = useMemo(() => {
        const FROM_DB: Record<string, string> = {
            ADMIN: 'admin', MANAGER: 'gestor', OPERATOR: 'operador', DEV: 'dev',
        };
        const map = new Map<string, string>();
        for (const note of apiNotes) {
            map.set(note.user.name, FROM_DB[note.user.role] ?? note.user.role.toLowerCase());
        }
        return map;
    }, [apiNotes]);

    const getRoleColor = (authorName: string) => {
        const role = roleByAuthor.get(authorName) ?? users.find(u => u.name === authorName)?.role ?? 'operador';
        const roleColors: Record<string, { bg: string; text: string; border: string }> = {
            admin: { bg: '#FFFFFF', text: '#000000', border: '#2979ff' },
            gestor: { bg: '#FFFFFF', text: '#000000', border: '#d500f9' },
            operador: { bg: '#FFFFFF', text: '#000000', border: '#ff9100' },
            dev: { bg: '#FFFFFF', text: '#000000', border: '#b2b2b2' },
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
            toast.error('Erro ao deletar nota. Tente novamente.');
        }
    };

    // Recarrega títulos/parcelas — usado depois de validar comprovante de parcela,
    // que muda o status dela no backend.
    const reloadTitles = () => {
        financialTitlesService.listByCustomer(customer.id).then((data: FinancialTitle[]) => setTitles(data)).catch(() => {});
    };

    return {
        reloadTitles,
        negotiations,
        titles,
        lockInfo,
        localReceipts,
        stickyNotes,
        installmentStats,
        minNegotiationValue,
        currentDebt,
        statsLoading: !titlesLoaded || !negotiationsLoaded,
        approvingIds,
        blacklist,
        blacklistSaving,
        handleAddToBlacklist,
        handleRemoveFromBlacklist,
        lastChargeAt,
        lastChargeLoaded,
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
