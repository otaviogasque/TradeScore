import {
  normalizePaymentMethodKey,
  validatePercentage,
  calculateCommission,
  DEFAULT_COMMISSION_PERCENTAGE,
} from './commission-rules';

describe('normalizePaymentMethodKey', () => {
  // As oito grafias abaixo são REAIS: saíram de um groupBy em
  // FinancialTitle.paymentMethod, onde "Cartão de Crédito Recorrente" aparece assim.
  // Antes da normalização, uma regra de comissão cobria uma delas e ignorava as
  // outras sete — sem erro visível, a comissão só caía no percentual padrão.
  const cartaoRecorrente = [
    'cartão de crédito recorrente',
    'CARTÃO DE CRÉDITO recorrente',
    'CARTÃO DE CRÉDITO RECORRENTE',
    'cartão de credito recorrente',
    'Cartão de Crédito Recorrente',
    'Cartão de crédito Recorrente',
    'Cartão de Crédito Recorrente ',
    'Cartão de crédito recorrente',
  ];

  it('colapsa as 8 grafias reais de "Cartão de Crédito Recorrente" numa chave só', () => {
    const keys = new Set(cartaoRecorrente.map(normalizePaymentMethodKey));
    expect(keys.size).toBe(1);
    expect([...keys][0]).toBe('cartao de credito recorrente');
  });

  it('ignora caixa, acento e espaço nas pontas', () => {
    expect(normalizePaymentMethodKey('  PIX  ')).toBe('pix');
    expect(normalizePaymentMethodKey('Boleto Bancário')).toBe('boleto bancario');
    expect(normalizePaymentMethodKey('BOLETO BANCÁRIO')).toBe('boleto bancario');
  });

  it('colapsa espaços internos duplicados', () => {
    expect(normalizePaymentMethodKey('Provi   MaaS')).toBe('provi maas');
  });

  it('trata null, undefined e vazio como chave vazia', () => {
    expect(normalizePaymentMethodKey(null)).toBe('');
    expect(normalizePaymentMethodKey(undefined)).toBe('');
    expect(normalizePaymentMethodKey('   ')).toBe('');
  });

  it('NÃO confunde formas de pagamento diferentes', () => {
    // Guarda contra normalizar demais: PIX e PIX Getnet são métodos distintos.
    expect(normalizePaymentMethodKey('pix')).not.toBe(normalizePaymentMethodKey('pix - getnet'));
    expect(normalizePaymentMethodKey('cartão de débito')).not.toBe(
      normalizePaymentMethodKey('cartão de crédito'),
    );
  });
});

describe('validatePercentage', () => {
  it('aceita os limites 0 e 100', () => {
    expect(validatePercentage(0)).toEqual([]);
    expect(validatePercentage(100)).toEqual([]);
  });

  it('rejeita fora da faixa', () => {
    expect(validatePercentage(-1)).toHaveLength(1);
    expect(validatePercentage(100.01)).toHaveLength(1);
  });
});

describe('calculateCommission', () => {
  it('calcula e arredonda para centavos', () => {
    expect(calculateCommission(1000, 5)).toBe(50);
    expect(calculateCommission(6771, 5)).toBe(338.55);
  });

  it('devolve 0 quando valor ou percentual não são positivos', () => {
    expect(calculateCommission(0, 5)).toBe(0);
    expect(calculateCommission(1000, 0)).toBe(0);
    expect(calculateCommission(-100, 5)).toBe(0);
  });

  it('usa 5% como padrão do sistema', () => {
    expect(DEFAULT_COMMISSION_PERCENTAGE).toBe(5);
  });
});
