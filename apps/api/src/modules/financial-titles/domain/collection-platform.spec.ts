import { PLATFORM_SQL_REGEX, platformOfPaymentMethod } from './collection-platform';

// Grafias medidas na origem (BigQuery, forma_recebimento) em 05/10/2026.
const DE_PLATAFORMA: Array<[string, string]> = [
  ['Provi MaaS', 'Provi'],
  ['PROVI MAAS', 'Provi'],
  ['Provi Maas', 'Provi'],
  ['Provi crédito Educacional', 'Provi'],
  ['tmb', 'TMB'],
  ['TMB', 'TMB'],
  ['Hotmart', 'Hotmart'],
  ['Hotmart Recorrente', 'Hotmart'],
];
const FORA_DE_PLATAFORMA = [
  'BOLETO BANCÁRIO', 'Paypal Recorrente', 'Meios Alternativos', 'Cartão de Crédito Recorrente',
  'Cheque / Negativado', 'CIELO', 'Mercado Pago', 'Transferência Bancária', '',
  'provisório', // não é "Provi": a comparação é por palavra
];

describe('platformOfPaymentMethod', () => {
  it.each(DE_PLATAFORMA)('%s → %s', (forma, esperado) => {
    expect(platformOfPaymentMethod(forma)).toBe(esperado);
  });

  it.each([...FORA_DE_PLATAFORMA, null, undefined])('%p não é plataforma', (forma) => {
    expect(platformOfPaymentMethod(forma as any)).toBeNull();
  });
});

// O SQL do dashboard usa PLATFORM_SQL_REGEX com ~*. \m e \M do Postgres são
// início e fim de palavra — o \b do JS. Convertida, a regex tem de classificar
// exatamente as mesmas grafias que a função, senão lista e dashboard divergem.
describe('PLATFORM_SQL_REGEX', () => {
  const comoJs = new RegExp(PLATFORM_SQL_REGEX.replace(/\\[mM]/g, '\\b'), 'i');

  it.each([...DE_PLATAFORMA.map(([f]) => f), ...FORA_DE_PLATAFORMA])('%p: SQL e função concordam', (forma) => {
    expect(comoJs.test(forma)).toBe(platformOfPaymentMethod(forma) !== null);
  });
});
