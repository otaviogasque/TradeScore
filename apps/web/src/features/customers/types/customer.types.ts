// Status derivado de FinancialTitle/Installment pelo backend (read model) —
// substitui o antigo DebtorStatus. 'acordado' deixou de existir (era um
// estado próprio de Debtor; negociações "acordadas" agora vivem só em
// Negotiation.status).
// em_dia: dívida aberta só com parcelas a vencer — não é inadimplente.
export type CustomerStatus = 'ativo' | 'em_dia' | 'em_negociacao' | 'quitado' | 'inativo';

// Enum cru do Prisma (Installment.status) — o backend não traduz este campo.
export type InstallmentStatus = 'PENDING' | 'PAID' | 'OVERDUE' | 'RENEGOTIATED' | 'CANCELLED';

// Enum cru do Prisma (FinancialTitle.status) — o backend não traduz este campo.
export type FinancialTitleStatus =
    | 'OPEN'
    | 'IN_NEGOTIATION'
    | 'PARTIALLY_PAID'
    | 'PAID'
    | 'WRITTEN_OFF'
    | 'CANCELLED';

export interface Installment {
    id: string;
    financialTitleId: string;
    sequenceNumber: number;
    dueDate: string;
    amount: number | null;
    status: InstallmentStatus;
    paidAmount: number | null;
    paidAt: string | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
    /** RENEGOTIATED só por negociação de pagamento único (1x, sem entrada): mostra "Pagamento em análise". */
    paymentInReview?: boolean;
}

export interface FinancialTitle {
    /** IN_NEGOTIATION só por pagamento de parcela em análise: mostra "Pagamento em análise". */
    paymentInReview?: boolean;
    id: string;
    customerId: string;
    description: string | null;
    costCenter: string | null;
    unit: string | null;
    paymentMethod: string | null;
    totalInstallments: number;
    totalAmount: number | null;
    isWrittenOff: boolean;
    status: FinancialTitleStatus;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
    installments?: Installment[];
}

export interface Customer {
    id: string;
    name: string;
    cpfCnpj: string | null;
    email: string | null;
    phone: string | null;
    ddi: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    zipCode: string | null;
    country: string | null;
    profession: string | null;
    tag: string | null;
    seller: string | null;
    notes: string | null;
    createdById: string | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
    createdBy?: { id: string; name: string } | null;
    // Blacklist: quando blacklistedAt está preenchido, o backend recusa registrar
    // negociação, emitir cobrança e gerar link para este cliente (422). Marcar e
    // desmarcar é exclusivo de Gestor/Admin/Dev — ver POST/DELETE
    // /customers/:id/blacklist.
    blacklistedAt: string | null;
    blacklistReason: string | null;
    blacklistedById: string | null;
    blacklistedBy?: { id: string; name: string } | null;
    // Tem renegociação no TradeScore que não foi cancelada nem descartada. Só vem
    // nas listagens (coluna "Renegociação" da Gestão de Inadimplentes).
    hasRenegotiation?: boolean;
    // Agregado de leitura (read model) calculado no backend a partir de
    // FinancialTitle/Installment — não é atributo cadastral do cliente.
    openAmount: number;
    status: CustomerStatus;
    titlesCount: number;
    oldestOverdueDueDate: string | null;
    // Data da cobrança mais recente emitida (qualquer forma de pagamento,
    // qualquer status). Só vem no DETALHE (GET /customers/:id) — a listagem não
    // carrega este campo.
    lastChargeAt?: string | null;
    // Produtos em débito: o digitado no cadastro (description) ou, nos títulos do
    // BigQuery, o centro de custo (costCenter) — ver productOfTitle na API.
    productDescriptions: string[];
    // Unidades das dívidas (Tribo, Aldeia, Outro) — filtro "Produto" da lista.
    units?: string[];
    // Cada produto com a unidade da dívida dele — "0523 Mem (Tribo)".
    products?: Array<{ name: string; unit: string | null }>;
    // Dívida cobrada por plataforma (Provi, TMB, Hotmart): fora de openAmount e
    // do status, que são só da TradeStars — ver collection-platform.ts na API.
    platforms?: CollectionPlatform[];
    platformOpenAmount?: number;
    // Toda a dívida é de plataforma: some da lista por padrão.
    onlyPlatformDebt?: boolean;
}

export type CollectionPlatform = 'Provi' | 'TMB' | 'Hotmart';

export interface CustomerFilters {
    status?: string[];
    tags?: string[];
    countries?: string[];
    valorMin?: string;
    valorMax?: string;
    dataInicio?: string;
    dataFim?: string;
    search?: string;
}

export interface CustomerStats {
    total: number;
    totalOpenAmount: number;
    averageDaysOverdue: number;
}
