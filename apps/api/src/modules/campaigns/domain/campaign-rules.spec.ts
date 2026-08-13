import { isCampaignApplicable, validateCampaignDates } from './campaign-rules';

describe('validateCampaignDates', () => {
  it('aceita datas válidas com endDate >= startDate', () => {
    expect(validateCampaignDates(new Date('2026-01-01'), new Date('2026-01-31'))).toEqual([]);
  });

  it('aceita startDate igual a endDate (campanha de 1 dia)', () => {
    expect(validateCampaignDates(new Date('2026-01-01'), new Date('2026-01-01'))).toEqual([]);
  });

  it('rejeita endDate anterior a startDate', () => {
    expect(validateCampaignDates(new Date('2026-02-01'), new Date('2026-01-01'))).not.toEqual([]);
  });

  it('rejeita datas inválidas', () => {
    expect(validateCampaignDates(new Date('invalid'), new Date('2026-01-01'))).not.toEqual([]);
  });
});

describe('isCampaignApplicable', () => {
  const today = new Date('2026-06-15');

  function campaign(overrides: Partial<{ startDate: Date; endDate: Date; isActive: boolean; deletedAt: Date | null }> = {}) {
    return {
      startDate: new Date('2026-06-01'),
      endDate: new Date('2026-06-30'),
      isActive: true,
      deletedAt: null,
      ...overrides,
    };
  }

  it('retorna true quando dentro do período, ativa e não removida', () => {
    expect(isCampaignApplicable(campaign(), today)).toBe(true);
  });

  it('retorna true nos limites exatos do período (inclusive)', () => {
    expect(isCampaignApplicable(campaign(), new Date('2026-06-01'))).toBe(true);
    expect(isCampaignApplicable(campaign(), new Date('2026-06-30'))).toBe(true);
  });

  it('retorna false antes do início ou depois do fim', () => {
    expect(isCampaignApplicable(campaign(), new Date('2026-05-31'))).toBe(false);
    expect(isCampaignApplicable(campaign(), new Date('2026-07-01'))).toBe(false);
  });

  it('retorna false quando isActive=false', () => {
    expect(isCampaignApplicable(campaign({ isActive: false }), today)).toBe(false);
  });

  it('retorna false quando deletedAt está preenchido', () => {
    expect(isCampaignApplicable(campaign({ deletedAt: new Date() }), today)).toBe(false);
  });
});
