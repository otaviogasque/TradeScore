import { api } from '@/lib/api/client';

export const negotiationsService = {
    list: (params?: { customerId?: string; status?: string; pendingDiscountApproval?: boolean }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/negotiations${query ? `?${query}` : ''}`);
    },

    get: (id: string) => api.get(`/negotiations/${id}`),

    create: (data: any) => api.post('/negotiations', data),

    update: (id: string, data: any) => api.put(`/negotiations/${id}`, data),

    // Baixa de fato (parcelas cobertas + amountRecovered/remainingBalance) roda no
    // backend — ver ManualApprovalNegotiationUseCase. Não envia nenhum valor calculado
    // aqui, só o id.
    manualApprove: (id: string) => api.post(`/negotiations/${id}/manual-approval`, {}),

    // Encerra a negociação (status CANCELLED), devolve as parcelas cobertas ao
    // estado anterior e registra o motivo nas observações. O backend só aceita para
    // negociações que ainda não terminaram (pendente/em andamento/acordado) e
    // notifica os gestores. Existia desde sempre no backend e não tinha nenhuma
    // tela chamando — a equipe usava "Descartar", que é outra coisa (soft delete,
    // reversível, sem motivo registrado e sem devolver as parcelas).
    close: (id: string, reason?: string) =>
        api.put(`/negotiations/${id}/close`, reason ? { reason } : {}),

    archive: (id: string) => api.put(`/negotiations/${id}/archive`, {}),

    reviewDiscountApproval: (id: string, decision: 'approved' | 'rejected') =>
        api.put(`/negotiations/${id}/discount-approval`, { decision }),

    // Termo de renegociação: status (PENDING/OK) e/ou o arquivo assinado (data URI,
    // mesmas regras do comprovante). Marcar OK com a entrada paga gera os boletos
    // futuros no backend.
    updateTerm: (id: string, data: { status?: 'PENDING' | 'OK'; fileUrl?: string; fileName?: string }) =>
        api.put(`/negotiations/${id}/term`, data),

    getTermFile: (id: string): Promise<{ url: string; fileName: string | null; mimeType: string | null }> =>
        api.get(`/negotiations/${id}/term/file`),

    // Soft-delete (reversível — ver listDiscarded/restore abaixo).
    remove: (id: string) => api.delete(`/negotiations/${id}`),

    listDiscarded: (params?: { customerId?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/negotiations/discarded${query ? `?${query}` : ''}`);
    },

    restore: (id: string) => api.post(`/negotiations/${id}/restore`, {}),

    checkLock: (customerId: string): Promise<{ lockedById: string | null; lockedByName: string | null }> =>
        api.get(`/negotiations/lock?customerId=${customerId}`),

    listNotes: (negotiationId: string) =>
        api.get(`/negotiations/${negotiationId}/notes`),

    createNote: (negotiationId: string, content: string) =>
        api.post(`/negotiations/${negotiationId}/notes`, { content }),

    deleteNote: (negotiationId: string, noteId: string) =>
        api.delete(`/negotiations/${negotiationId}/notes/${noteId}`),
};