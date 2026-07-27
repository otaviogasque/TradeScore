export const formatCurrency = (value: number | undefined | null): string => {
    if (value === null || value === undefined || isNaN(value)) return 'R$ 0,00';
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    }).format(value);
};

export const formatCPFCNPJ = (value: string): string => {
    if (!value) return '-';
    const numbers = value.replace(/\D/g, '');
    if (numbers.length === 11) {
        return numbers.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    } else if (numbers.length === 14) {
        return numbers.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
    }
    return value;
};

export const formatPhone = (value: string): string => {
    if (!value) return '-';
    const numbers = value.replace(/\D/g, '');
    if (numbers.length === 11) {
        return numbers.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
    } else if (numbers.length === 10) {
        return numbers.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
    }
    return value;
};

export const formatDate = (date: string | Date): string => {
    if (!date) return '-';
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleDateString('pt-BR');
};

export const formatDateTime = (date: string | Date): string => {
    if (!date) return '-';
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleString('pt-BR');
};

export const formatPercentage = (value: number): string => {
    return `${value.toFixed(2)}%`;
};

// Chaves compartilhadas entre os status derivados de Customer, Negotiation,
// PaymentLink e Receipt — cada domínio usa só um subconjunto destas chaves,
// então valores em comum (ex.: "pendente", "cancelado") têm o mesmo
// significado/rótulo em todos os domínios que os usam.
// Paleta fixa do design system (ver token set "04 — Tags de Status") — texto
// preto sobre todas as cores, exceto vermelho (Status/Red), que exige branco.
export const getStatusColor = (status: string): string => {
    const colors: Record<string, string> = {
        // Customer (derivado de FinancialTitle/Installment)
        ativo: 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]',
        em_negociacao: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]',
        quitado: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]',
        inativo: 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]',
        // Negotiation
        em_andamento: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]',
        acordado: 'bg-[#2979ff]/10 text-[#2979ff] border border-[#2979ff]',
        concluido: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]',
        // PaymentLink
        pago: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]',
        expirado: 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]',
        cancelado: 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]',
        // Receipt
        validado: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]',
        rejeitado: 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]',
        // Compartilhado (Negotiation/PaymentLink/Receipt)
        pendente: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]',
    };
    return colors[status] || 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]';
};

export const getStatusLabel = (status: string): string => {
    const labels: Record<string, string> = {
        // Customer (derivado de FinancialTitle/Installment)
        ativo: 'Inadimplente',
        em_negociacao: 'Em Negociação',
        quitado: 'Adimplente',
        inativo: 'Inativo',
        // Negotiation
        em_andamento: 'Em Andamento',
        acordado: 'Acordado',
        concluido: 'Concluído',
        // PaymentLink
        pago: 'Pago',
        expirado: 'Expirado',
        cancelado: 'Cancelado',
        // Receipt
        validado: 'Validado',
        rejeitado: 'Rejeitado',
        // Compartilhado (Negotiation/PaymentLink/Receipt)
        pendente: 'Pendente',
    };
    return labels[status] || status;
};

export const getRoleLabel = (role: string): string => {
    const labels: Record<string, string> = {
        operador: 'Operador',
        gestor: 'Gestor',
        admin: 'Administrador',
        dev: 'Dev',
    };
    return labels[role] || role;
};

// Mesmo estilo de pill das tags de status (fundo 10%, borda + texto na cor),
// mas usando só cores da paleta do design system — ver "04 — Tags de Status".
export const getRoleBadgeColor = (role: string): string => {
    const colors: Record<string, string> = {
        operador: 'bg-[#2979ff]/10 text-[#2979ff] border border-[#2979ff]',
        gestor: 'bg-[#d500f9]/10 text-[#d500f9] border border-[#d500f9]',
        admin: 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]',
        dev: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]',
    };
    return colors[role] || 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]';
};
