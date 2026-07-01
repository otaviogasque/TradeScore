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

export const getStatusColor = (status: string): string => {
    const colors: Record<string, string> = {
        ativo: 'bg-red-100 text-red-700',
        em_negociacao: 'bg-yellow-100 text-yellow-700',
        acordado: 'bg-blue-100 text-blue-700',
        quitado: 'bg-green-100 text-green-700',
        inativo: 'bg-gray-100 text-gray-700',
        falhado: 'bg-red-100 text-red-700',
        concluido: 'bg-green-100 text-green-700',
        gerado: 'bg-blue-100 text-blue-700',
        acessado: 'bg-yellow-100 text-yellow-700',
        pago: 'bg-green-100 text-green-700',
        expirado: 'bg-gray-100 text-gray-700',
        aguardando: 'bg-yellow-100 text-yellow-700',
        aprovado: 'bg-green-100 text-green-700',
        pendente: 'bg-blue-100 text-blue-700',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
};

export const getStatusLabel = (status: string): string => {
    const labels: Record<string, string> = {
        ativo: 'Inadimplente',
        em_negociacao: 'Em Negociação',
        acordado: 'Parcialmente Pago',
        quitado: 'Adimplente',
        inativo: 'Inativo',
        falhado: 'Falhado',
        concluido: 'Concluído',
        gerado: 'Gerado',
        acessado: 'Acessado',
        pago: 'Pago',
        expirado: 'Expirado',
        aguardando: 'Aguardando',
        aprovado: 'Aprovado',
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
