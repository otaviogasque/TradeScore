import { CountryCode, parsePhoneNumberFromString } from 'libphonenumber-js/max';

/**
 * País do aluno a partir do DDI do telefone.
 *
 * O BigQuery (`inadimplentes`) não tem coluna de país, então todo aluno vindo da
 * sincronização ficava sem país — e o filtro "País" da tela de Alunos não achava
 * ninguém (medido em 05/10/2026: 10.208 de 10.208 sem país). O telefone vem em
 * formato internacional sem o "+" ("5511987654321", "351918990098").
 *
 * - Número válido: o país do número (resolve DDIs compartilhados, como +1 e +44).
 * - Começa com 55 mas é inválido: Brasil. É o caso mais comum da base — celular
 *   no formato antigo, sem o 9 ("554198290100").
 * - Tem cara de número brasileiro SEM o 55 (DDD válido + 8 ou 9 dígitos): sem
 *   país. Lido com "+", um "41 99123-4567" de Curitiba vira Suíça, um "43…" de
 *   Londrina vira Áustria, um "81…" de Recife vira Japão — medido na base.
 * - O resto: sem país. Melhor sem país do que com o país errado.
 *
 * O nome sai em português ("Brasil", "Estados Unidos"), igual à lista do filtro
 * (apps/web/src/lib/constants/countries.ts).
 */

const nomes = new Intl.DisplayNames(['pt-BR'], { type: 'region' });

const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
].map(String));

/** DDD + celular (9 + 8 dígitos) ou DDD + 8 dígitos (fixo ou celular antigo). */
function pareceBrasileiroSemDdi(digits: string): boolean {
  if (!DDDS.has(digits.slice(0, 2))) return false;
  if (digits.length === 11) return digits[2] === '9';
  return digits.length === 10 && /[2-9]/.test(digits[2]);
}

export function countryFromPhone(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 8) return null;

  let country: CountryCode | undefined;
  if (digits.startsWith('55') && digits.length >= 12 && digits.length <= 13) {
    country = 'BR';
  } else if (!pareceBrasileiroSemDdi(digits)) {
    const parsed = parsePhoneNumberFromString(`+${digits}`);
    if (parsed?.isValid()) country = parsed.country;
  }
  return country ? (nomes.of(country) ?? null) : null;
}
