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
});
