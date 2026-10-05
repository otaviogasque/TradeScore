import {
  DEFAULT_COMMISSION_CONFIG,
  daysOverdueAtAgreement,
  parseCommissionConfig,
  snapshotFor,
  splitCommission,
  tierPercentFor,
  validateCommissionConfig,
} from './commission-policy';

const tiers = DEFAULT_COMMISSION_CONFIG.tiers;

describe('tierPercentFor (tabela da cobrança)', () => {
  it.each([
    [0, 1], [15, 1], [16, 2], [30, 2], [31, 11], [90, 11], [91, 12],
    [180, 12], [181, 13], [365, 13], [366, 15], [2000, 15],
  ])('%i dias de atraso -> %i%%', (dias, percent) => {
    expect(tierPercentFor(dias, tiers)).toBe(percent);
  });
});

describe('daysOverdueAtAgreement', () => {
  it('conta da parcela MAIS ANTIGA até o dia do acordo, ignorando a hora', () => {
    const acordo = new Date('2026-08-15T22:30:00Z');
    expect(daysOverdueAtAgreement(acordo, [new Date('2026-08-01'), new Date('2026-07-01')])).toBe(45);
  });

  it('sem parcela vencida (ou só futuras) dá zero', () => {
    expect(daysOverdueAtAgreement(new Date('2026-08-15'), [])).toBe(0);
    expect(daysOverdueAtAgreement(new Date('2026-08-15'), [new Date('2026-09-01')])).toBe(0);
  });
});

describe('snapshotFor / splitCommission', () => {
  const config = { ...DEFAULT_COMMISSION_CONFIG, partnerUserId: 'simone' };

  it('quem negociou fica com 18,18% e a dupla com 81,82%', () => {
    const snap = snapshotFor({ createdAt: new Date('2026-08-15'), createdById: 'alice' }, [new Date('2026-07-01')], config);
    expect(snap).toEqual({ rate: 11, daysOverdue: 45, partnerId: 'simone', negotiatorShare: 18.18 });

    // R$ 10.000 recebidos a 11% = R$ 1.100; 18,18% disso = R$ 199,98.
    expect(splitCommission(10000, snap)).toEqual({ total: 1100, negotiator: 199.98, partner: 900.02 });
  });

  it('a parceira negociando sozinha fica com tudo', () => {
    const snap = snapshotFor({ createdAt: new Date('2026-08-15'), createdById: 'simone' }, [new Date('2026-08-10')], config);
    expect(snap).toMatchObject({ partnerId: null, negotiatorShare: 100 });
    expect(splitCommission(1000, snap)).toEqual({ total: 10, negotiator: 10, partner: 0 });
  });

  it('sem dupla configurada, quem negociou fica com tudo', () => {
    const snap = snapshotFor({ createdAt: new Date('2026-08-15'), createdById: 'alice' }, [], DEFAULT_COMMISSION_CONFIG);
    expect(snap.partnerId).toBeNull();
  });

  it('nada recebido, nada de comissão', () => {
    expect(splitCommission(0, { rate: 15, partnerId: 'simone', negotiatorShare: 18.18 })).toEqual({ total: 0, negotiator: 0, partner: 0 });
  });
});

describe('validateCommissionConfig / parseCommissionConfig', () => {
  it('a configuração padrão é válida', () => {
    expect(validateCommissionConfig(DEFAULT_COMMISSION_CONFIG)).toEqual([]);
  });

  it('recusa faixas fora de ordem, sem a faixa final aberta e percentuais inválidos', () => {
    expect(validateCommissionConfig({ ...DEFAULT_COMMISSION_CONFIG, tiers: [{ maxDays: 30, percent: 1 }, { maxDays: 15, percent: 2 }, { maxDays: null, percent: 3 }] })).not.toEqual([]);
    expect(validateCommissionConfig({ ...DEFAULT_COMMISSION_CONFIG, tiers: [{ maxDays: 30, percent: 1 }] })).not.toEqual([]);
    expect(validateCommissionConfig({ ...DEFAULT_COMMISSION_CONFIG, tiers: [{ maxDays: null, percent: 101 }] })).not.toEqual([]);
    expect(validateCommissionConfig({ ...DEFAULT_COMMISSION_CONFIG, negotiatorShare: 120 })).not.toEqual([]);
  });

  it('valor ausente ou corrompido em settings cai no padrão', () => {
    expect(parseCommissionConfig(null)).toEqual(DEFAULT_COMMISSION_CONFIG);
    expect(parseCommissionConfig('{quebrado')).toEqual(DEFAULT_COMMISSION_CONFIG);
    const salvo = { ...DEFAULT_COMMISSION_CONFIG, partnerUserId: 'simone', negotiatorShare: 20 };
    expect(parseCommissionConfig(JSON.stringify(salvo))).toEqual(salvo);
  });
});
