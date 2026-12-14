import { validateSettingValueForKey } from './settings-rules';

describe('validateSettingValueForKey', () => {
  it('não impõe faixa para chaves desconhecidas (fora da lista de percentuais)', () => {
    expect(validateSettingValueForKey('some_other_key', '999999')).toEqual([]);
  });

  it('aceita max_discount_percent dentro de 0-100', () => {
    expect(validateSettingValueForKey('max_discount_percent', '15')).toEqual([]);
    expect(validateSettingValueForKey('max_discount_percent', '0')).toEqual([]);
    expect(validateSettingValueForKey('max_discount_percent', '100')).toEqual([]);
  });

  it('rejeita max_discount_percent fora de 0-100', () => {
    expect(validateSettingValueForKey('max_discount_percent', '150')).not.toEqual([]);
    expect(validateSettingValueForKey('max_discount_percent', '-1')).not.toEqual([]);
  });

  it('rejeita valor não numérico para chave de percentual', () => {
    expect(validateSettingValueForKey('late_payment_penalty_percent', 'abc')).not.toEqual([]);
  });

  it('rejeita late_payment_interest_rate_monthly fora de 0-100', () => {
    expect(validateSettingValueForKey('late_payment_interest_rate_monthly', '101')).not.toEqual([]);
  });

  describe('late_payment_interest_tiers', () => {
    it('aceita faixas crescentes com a última sem teto de dias', () => {
      const value = JSON.stringify([
        { maxDays: 30, monthlyRate: 1 },
        { maxDays: 60, monthlyRate: 2 },
        { maxDays: null, monthlyRate: 3 },
      ]);
      expect(validateSettingValueForKey('late_payment_interest_tiers', value)).toEqual([]);
    });

    it('rejeita JSON inválido', () => {
      expect(validateSettingValueForKey('late_payment_interest_tiers', '{not json')).not.toEqual([]);
    });

    it('rejeita lista vazia', () => {
      expect(validateSettingValueForKey('late_payment_interest_tiers', '[]')).not.toEqual([]);
    });

    it('rejeita faixa intermediária sem teto de dias', () => {
      const value = JSON.stringify([
        { maxDays: null, monthlyRate: 1 },
        { maxDays: 60, monthlyRate: 2 },
      ]);
      expect(validateSettingValueForKey('late_payment_interest_tiers', value)).not.toEqual([]);
    });

    it('rejeita faixas fora de ordem (teto não crescente)', () => {
      const value = JSON.stringify([
        { maxDays: 60, monthlyRate: 1 },
        { maxDays: 30, monthlyRate: 2 },
      ]);
      expect(validateSettingValueForKey('late_payment_interest_tiers', value)).not.toEqual([]);
    });

    it('rejeita taxa mensal fora de 0-100', () => {
      const value = JSON.stringify([{ maxDays: null, monthlyRate: 150 }]);
      expect(validateSettingValueForKey('late_payment_interest_tiers', value)).not.toEqual([]);
    });
  });

  it('max_proposed_amount_percent: entre 100 e 200', () => {
    expect(validateSettingValueForKey('max_proposed_amount_percent', '120')).toEqual([]);
    expect(validateSettingValueForKey('max_proposed_amount_percent', '99')).not.toEqual([]);
    expect(validateSettingValueForKey('max_proposed_amount_percent', '250')).not.toEqual([]);
  });
});
