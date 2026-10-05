/**
 * Comissão da cobrança (regra de 05/10/2026, substitui a taxa por usuário e a
 * regra por forma de pagamento):
 *
 * 1. O percentual vem do TEMPO DE ATRASO da dívida — dias entre o vencimento da
 *    parcela mais antiga renegociada e o dia em que a negociação foi criada. A
 *    faixa fica fixa no acordo: o aluno demorar para pagar não muda a comissão.
 * 2. Aplica sobre o valor RECEBIDO (Negotiation.amountRecovered), que cresce a
 *    cada pagamento confirmado e encolhe no estorno.
 * 3. A comissão é dividida numa dupla: quem negociou fica com `negotiatorShare`%
 *    e a parceira (hoje a Simone) com o resto. Se a própria parceira negociou,
 *    ou não há parceira configurada, quem negociou fica com tudo.
 *
 * Faixas e split ficam em `settings` (chave COMMISSION_CONFIG_KEY) e são
 * editáveis na tela de Comissões. No fechamento do acordo a taxa, o atraso e o
 * split são gravados em `commissions` — mudar a configuração depois vale para os
 * acordos novos, não reescreve os antigos.
 */

export const COMMISSION_CONFIG_KEY = 'commission_config';

export interface CommissionTier {
  /** Teto da faixa, inclusive ("até 15 dias"). null = sem teto (só na última). */
  maxDays: number | null;
  percent: number;
}

export interface CommissionConfig {
  tiers: CommissionTier[];
  /** Quem faz dupla com todo mundo que negocia. null = sem split. */
  partnerUserId: string | null;
  /** Parte de quem negociou, em %. A parceira fica com 100 - isso. */
  negotiatorShare: number;
}

export const DEFAULT_COMMISSION_CONFIG: CommissionConfig = {
  tiers: [
    { maxDays: 15, percent: 1 },
    { maxDays: 30, percent: 2 },
    { maxDays: 90, percent: 11 },
    { maxDays: 180, percent: 12 },
    { maxDays: 365, percent: 13 },
    { maxDays: null, percent: 15 },
  ],
  partnerUserId: null,
  negotiatorShare: 18.18,
};

export function validateCommissionConfig(config: CommissionConfig): string[] {
  const errors: string[] = [];
  const { tiers, negotiatorShare } = config;
  if (!Array.isArray(tiers) || tiers.length === 0) {
    return ['Informe ao menos uma faixa de atraso'];
  }
  let anterior = -1;
  tiers.forEach((tier, index) => {
    const label = `Faixa ${index + 1}`;
    const percent = Number(tier?.percent);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      errors.push(`${label}: percentual deve estar entre 0 e 100`);
    }
    const isLast = index === tiers.length - 1;
    if (tier?.maxDays == null) {
      if (!isLast) errors.push(`${label}: só a última faixa pode ficar sem limite de dias`);
      return;
    }
    const days = Number(tier.maxDays);
    if (!Number.isInteger(days) || days <= anterior) {
      errors.push(`${label}: o limite de dias deve ser inteiro e maior que o da faixa anterior`);
    } else {
      anterior = days;
    }
  });
  if (tiers[tiers.length - 1]?.maxDays != null) {
    errors.push('A última faixa deve ficar sem limite de dias ("mais de ...")');
  }
  const share = Number(negotiatorShare);
  if (!Number.isFinite(share) || share < 0 || share > 100) {
    errors.push('A parte de quem negociou deve estar entre 0% e 100%');
  }
  return errors;
}

/** Lê o JSON gravado em settings; ausente ou inválido cai no padrão. */
export function parseCommissionConfig(raw: string | null | undefined): CommissionConfig {
  if (!raw) return DEFAULT_COMMISSION_CONFIG;
  try {
    const parsed = JSON.parse(raw);
    const config: CommissionConfig = {
      tiers: parsed?.tiers,
      partnerUserId: parsed?.partnerUserId ?? null,
      negotiatorShare: Number(parsed?.negotiatorShare),
    };
    return validateCommissionConfig(config).length === 0 ? config : DEFAULT_COMMISSION_CONFIG;
  } catch {
    return DEFAULT_COMMISSION_CONFIG;
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayOf = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** Dias entre o vencimento mais antigo e o acordo; 0 se nada estava vencido. */
export function daysOverdueAtAgreement(agreementDate: Date, dueDates: Date[]): number {
  if (dueDates.length === 0) return 0;
  const maisAntiga = Math.min(...dueDates.map(dayOf));
  return Math.max(0, Math.round((dayOf(agreementDate) - maisAntiga) / DAY_MS));
}

export function tierPercentFor(days: number, tiers: CommissionTier[]): number {
  const tier = tiers.find((t) => t.maxDays == null || days <= t.maxDays) ?? tiers[tiers.length - 1];
  return Number(tier?.percent ?? 0);
}

/** O que fica gravado no fechamento do acordo. */
export interface CommissionSnapshot {
  rate: number;
  daysOverdue: number;
  partnerId: string | null;
  negotiatorShare: number;
}

export function snapshotFor(
  negotiation: { createdAt: Date; createdById: string },
  dueDates: Date[],
  config: CommissionConfig,
): CommissionSnapshot {
  const daysOverdue = daysOverdueAtAgreement(negotiation.createdAt, dueDates);
  const semDupla = !config.partnerUserId || config.partnerUserId === negotiation.createdById;
  return {
    rate: tierPercentFor(daysOverdue, config.tiers),
    daysOverdue,
    partnerId: semDupla ? null : config.partnerUserId,
    negotiatorShare: semDupla ? 100 : Number(config.negotiatorShare),
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface CommissionSplit {
  total: number;
  negotiator: number;
  partner: number;
}

export function splitCommission(recovered: number, snapshot: Pick<CommissionSnapshot, 'rate' | 'partnerId' | 'negotiatorShare'>): CommissionSplit {
  if (recovered <= 0 || snapshot.rate <= 0) return { total: 0, negotiator: 0, partner: 0 };
  const total = round2((recovered * snapshot.rate) / 100);
  if (!snapshot.partnerId) return { total, negotiator: total, partner: 0 };
  const negotiator = round2((total * snapshot.negotiatorShare) / 100);
  return { total, negotiator, partner: round2(total - negotiator) };
}
