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
export const getStatusColor = (status: string): string => {
    const colors: Record<string, string> = {
        // Customer (derivado de FinancialTitle/Installment)
        ativo: 'bg-red-100 text-red-700',
        em_negociacao: 'bg-yellow-100 text-yellow-700',
        quitado: 'bg-green-100 text-green-700',
        inativo: 'bg-gray-100 text-gray-700',
        // Negotiation
        em_andamento: 'bg-yellow-100 text-yellow-700',
        acordado: 'bg-blue-100 text-blue-700',
        concluido: 'bg-green-100 text-green-700',
        // PaymentLink
        pago: 'bg-green-100 text-green-700',
        expirado: 'bg-gray-100 text-gray-700',
        cancelado: 'bg-red-100 text-red-700',
        // Receipt
        validado: 'bg-green-100 text-green-700',
        rejeitado: 'bg-red-100 text-red-700',
        // Compartilhado (Negotiation/PaymentLink/Receipt)
        pendente: 'bg-blue-100 text-blue-700',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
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

export const getRoleBadgeColor = (role: string): string => {
    const colors: Record<string, string> = {
        operador: 'bg-blue-100 text-blue-700',
        gestor: 'bg-purple-100 text-purple-700',
        admin: 'bg-red-100 text-red-700',
        dev: 'bg-emerald-100 text-emerald-700',
    };
    return colors[role] || 'bg-gray-100 text-gray-700';
};
