/**
 * Dívida cobrada por uma plataforma de pagamento, e não pela TradeStars.
 *
 * Decisão de 05/10/2026: aluno inadimplente na Provi, na TMB ou na Hotmart não
 * é carteira da cobrança — quem cobra é a plataforma (na Provi, o aluno deve à
 * própria Provi, que financiou o curso). O TradeScore esconde esses alunos por
 * padrão, marca com selo quando aparecem, tira essa dívida do valor devido e do
 * dashboard, e recusa negociar parcela dela.
 *
 * A plataforma vem da forma de recebimento do título (`paymentMethod`, coluna
 * `forma_recebimento` do BigQuery). Medido na origem em 05/10/2026: "Provi MaaS"
 * (20.243 linhas), "PROVI MAAS", "Provi Maas", "Provi crédito Educacional",
 * "tmb", "TMB", "Hotmart", "Hotmart Recorrente" — daí a comparação sem caixa e
 * por palavra.
 *
 * O SQL do dashboard aplica a mesma regra (PLATFORM_SQL_REGEX); as duas têm de
 * andar juntas, senão a lista e o dashboard contam coisas diferentes.
 */
export type CollectionPlatform = 'Provi' | 'TMB' | 'Hotmart';

const PLATAFORMAS: Array<[RegExp, CollectionPlatform]> = [
  [/\bprovi\b/i, 'Provi'],
  [/\btmb\b/i, 'TMB'],
  [/\bhotmart\b/i, 'Hotmart'],
];

export function platformOfPaymentMethod(paymentMethod: string | null | undefined): CollectionPlatform | null {
  if (!paymentMethod) return null;
  for (const [regex, plataforma] of PLATAFORMAS) {
    if (regex.test(paymentMethod)) return plataforma;
  }
  return null;
}

/** Equivalente em Postgres de platformOfPaymentMethod != null (usar com `~*`). */
export const PLATFORM_SQL_REGEX = '\\m(provi|tmb|hotmart)\\M';
