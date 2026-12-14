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

/**
 * Data SEM hora — vencimento de parcela, de cobrança, primeiro vencimento do plano.
 *
 * Esses campos são datas de calendário gravadas como meia-noite UTC
 * ("2026-09-10T00:00:00.000Z"). `formatDate` converte para o fuso do navegador,
 * e no Brasil (UTC-3) isso é 21h do dia ANTERIOR: o vencimento do dia 10
 * aparecia como dia 09 (caso relatado em 09/11/2026). Aqui a data é lida em UTC,
 * que é como foi gravada. Medido no banco na mesma data: 126.175 de 126.185
 * parcelas e todas as cobranças estão à meia-noite UTC; as outras 10 estão às
 * 14h UTC, que em UTC também dá o dia certo.
 *
 * Para instantes (criado em, pago em, expira em), continue usando formatDate.
 */
export const formatDateOnly = (date: string | Date | null | undefined): string => {
    if (!date) return '-';
    const d = typeof date === 'string' ? new Date(date) : date;
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
};

/** "AAAA-MM-DD" do dia de hoje no fuso de quem está usando. */
function todayKey(): string {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${mm}-${dd}`;
}

/**
 * Vencimento (data sem hora, ver formatDateOnly) é hoje ou depois? Compara as
 * datas de calendário, não instantes: com `new Date(dueDate) >= início de hoje`,
 * a parcela que vence HOJE (meia-noite UTC = 21h de ontem em Brasília) contava
 * como já vencida.
 */
export const isDueTodayOrLater = (dueDate: string | Date | null | undefined): boolean => {
    if (!dueDate) return false;
    const d = typeof dueDate === 'string' ? new Date(dueDate) : dueDate;
    if (Number.isNaN(d.getTime())) return false;
    return d.toISOString().slice(0, 10) >= todayKey();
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
/**
 * Variante da <Badge> para cada status de negócio.
 *
 * Substitui o antigo `getStatusColor`, que devolvia classes Tailwind soltas e
 * montava um pill à mão em paralelo ao componente <Badge> — duas aparências
 * diferentes para a mesma coisa. Pior: ele pintava o TEXTO com a cor de status
 * (`text-[#ff0000]`), quando a regra do token set "04" é texto sempre preto, e
 * usava rounded-full + py-1 em vez do raio de 19px e da altura de 28px do spec.
 *
 * Devolver só a variante mantém cor, borda, raio, altura e cor do texto num
 * lugar só: o componente <Badge>.
 */
export type StatusVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'purple';

export const getStatusVariant = (status: string): StatusVariant => {
    const variants: Record<string, StatusVariant> = {
        // Customer (derivado de FinancialTitle/Installment)
        ativo: 'danger',
        em_dia: 'info',
        em_negociacao: 'warning',
        quitado: 'success',
        inativo: 'default',
        // Negotiation
        em_andamento: 'warning',
        acordado: 'info',
        concluido: 'success',
        // PaymentLink
        pago: 'success',
        expirado: 'default',
        cancelado: 'danger',
        // Receipt
        validado: 'success',
        rejeitado: 'danger',
        // Compartilhado (Negotiation/PaymentLink/Receipt)
        pendente: 'warning',
    };
    return variants[status] ?? 'default';
};

export const getStatusLabel = (status: string): string => {
    const labels: Record<string, string> = {
        // Customer (derivado de FinancialTitle/Installment)
        ativo: 'Inadimplente',
        em_dia: 'Em dia',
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
