export interface UserCommission {
    userId: string;
    userName: string;
    totalNegotiations: number;
    totalRecovered: number;
    /** Percentual médio da faixa de atraso nas negociações da pessoa, antes do split. */
    effectiveRate: number;
    /** ownCommission + partnerCommission. */
    commission: number;
    /** Parte da pessoa nas negociações que ela fez. */
    ownCommission: number;
    /** Parte da pessoa como dupla nas negociações de outra pessoa. */
    partnerCommission: number;
}

export interface CommissionFilters {
    startDate?: string;
    endDate?: string;
    userId?: string;
}

/** Faixa de atraso: até `maxDays` dias (inclusive); null = sem limite (última). */
export interface CommissionTier {
    maxDays: number | null;
    percent: number;
}

/** Regra de comissão da cobrança — ver commission-policy.ts na API. */
export interface CommissionConfig {
    tiers: CommissionTier[];
    /** Quem faz dupla com todo mundo que negocia. null = sem split. */
    partnerUserId: string | null;
    /** Parte de quem negociou, em %. A dupla fica com 100 - isso. */
    negotiatorShare: number;
    partnerName?: string | null;
}
