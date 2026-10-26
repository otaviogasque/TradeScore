import { api } from '@/lib/api/client';

export const receiptsService = {
    // Desembrulha `.data` — a API agora pagina e retorna
    // { data, total, page, limit, totalPages }. Mantido retornando array pros
    // consumidores escopados por negociação (modais), que trazem poucas linhas.
    // customerId/installmentId: comprovantes de PARCELA (baixa de parcela já paga
    // por fora) — os de negociação vêm por negotiationId.
    list: async (params?: { negotiationId?: string; status?: string; customerId?: string; installmentId?: string; limit?: string }): Promise<any[]> => {
        const query = new URLSearchParams(params as any).toString();
        const res = await api.get(`/receipts${query ? `?${query}` : ''}`);
        return Array.isArray(res) ? res : (res?.data ?? []);
    },

    // Envelope completo pra tela principal de Comprovantes, que precisa do
    // total e da página pra paginar de verdade (sem baixar a tabela inteira).
    listPaged: (params: { page: number; limit: number; negotiationId?: string; status?: string }) => {
        const query = new URLSearchParams(params as any).toString();
        return api.get(`/receipts?${query}`);
    },

    // Exatamente um alvo: negotiationId OU installmentId.
    create: (data: { negotiationId?: string; installmentId?: string; fileUrl: string; fileName: string }) =>
        api.post('/receipts', data),

    updateStatus: (id: string, status: string) =>
        api.patch(`/receipts/${id}/status`, { status }),
};
