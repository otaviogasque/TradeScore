export const formatCurrency = (value: number): string => {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    }).format(value);
};

export const formatDate = (date: string): string => {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
};

export const formatPhone = (phone: string): string => {
    if (!phone) return '-';
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11) {
        return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`;
    }
    if (cleaned.length === 10) {
        return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 6)}-${cleaned.slice(6)}`;
    }
    return phone;
};

export const formatCPFCNPJ = (value: string): string => {
    if (!value) return '-';
    const cleaned = value.replace(/\D/g, '');
    if (cleaned.length === 11) {
        return `${cleaned.slice(0, 3)}.${cleaned.slice(3, 6)}.${cleaned.slice(6, 9)}-${cleaned.slice(9)}`;
    }
    if (cleaned.length === 14) {
        return `${cleaned.slice(0, 2)}.${cleaned.slice(2, 5)}.${cleaned.slice(5, 8)}/${cleaned.slice(8, 12)}-${cleaned.slice(12)}`;
    }
    return value;
};

export const getStatusColor = (status: string): string => {
    const colors: Record<string, string> = {
        ativo: 'bg-red-100 text-red-800',
        em_negociacao: 'bg-yellow-100 text-yellow-800',
        acordado: 'bg-blue-100 text-blue-800',
        quitado: 'bg-green-100 text-green-800',
        inativo: 'bg-gray-100 text-gray-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
};

export const getStatusLabel = (status: string): string => {
    const labels: Record<string, string> = {
        ativo: 'Inadimplente',
        em_negociacao: 'Em Negociação',
        acordado: 'Parcialmente Pago',
        quitado: 'Adimplente',
        inativo: 'Inativo',
    };
    return labels[status] || status;
};

export const getRoleLabel = (role: string): string => {
    const labels: Record<string, string> = {
        admin: 'Administrador',
        gestor: 'Gestor',
        operador: 'Operador',
    };
    return labels[role] || role;
};