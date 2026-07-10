import {
  CompositeAttributesGroupingStrategy,
  customerIdentityKeyFor,
} from './financial-title-grouping.strategy';
import { InadimplenteSourceRow } from './inadimplente-source-row';

function makeRow(overrides: Partial<InadimplenteSourceRow> = {}): InadimplenteSourceRow {
  return {
    id: 'row-1',
    realId: 'mysql-pk-1',
    dueDate: '2026-08-01',
    daysOverdue: 0,
    customerName: 'João Silva',
    description: 'Curso X',
    paymentMethod: 'pix',
    costCenter: 'Vendas',
    unit: 'SP',
    installmentNumber: '1',
    totalInstallments: '3',
    amount: 150,
    amountCents: 15000,
    isWrittenOff: 0,
    profile: 'lead',
    email: 'joao@example.com',
    phone: '11999999999',
    loadedAt: '2026-07-09T10:00:00Z',
    ...overrides,
  };
}

describe('customerIdentityKeyFor', () => {
  it('prioriza email quando presente', () => {
    const key = customerIdentityKeyFor(makeRow({ email: 'A@Example.com', phone: '111' }));
    expect(key).toBe('email:a@example.com');
  });

  it('cai para telefone quando email ausente', () => {
    const key = customerIdentityKeyFor(makeRow({ email: null, phone: '(11) 99999-9999' }));
    expect(key).toBe('phone:11999999999');
  });

  it('cai para nome quando email e telefone ausentes', () => {
    const key = customerIdentityKeyFor(makeRow({ email: null, phone: null, customerName: 'Maria' }));
    expect(key).toBe('name:maria');
  });
});

describe('CompositeAttributesGroupingStrategy', () => {
  const strategy = new CompositeAttributesGroupingStrategy();

  it('gera a mesma chave para linhas com mesmo cliente/description/costCenter/unit/totalInstallments', () => {
    const a = makeRow({ id: 'r1', realId: 'mysql-pk-1', installmentNumber: '1' });
    const b = makeRow({ id: 'r2', realId: 'mysql-pk-2', installmentNumber: '2' });
    expect(strategy.groupKeyFor(a)).toBe(strategy.groupKeyFor(b));
  });

  it('ignora real_id — parcelas do mesmo contrato têm real_id diferentes', () => {
    const a = makeRow({ realId: 'aaa' });
    const b = makeRow({ realId: 'zzz' });
    expect(strategy.groupKeyFor(a)).toBe(strategy.groupKeyFor(b));
  });

  it('gera chaves diferentes quando o cliente difere', () => {
    const a = makeRow({ email: 'joao@example.com' });
    const b = makeRow({ email: 'maria@example.com' });
    expect(strategy.groupKeyFor(a)).not.toBe(strategy.groupKeyFor(b));
  });

  it('gera chaves diferentes quando description difere', () => {
    const a = makeRow({ description: 'Curso X' });
    const b = makeRow({ description: 'Curso Y' });
    expect(strategy.groupKeyFor(a)).not.toBe(strategy.groupKeyFor(b));
  });

  it('gera chaves diferentes quando totalInstallments difere', () => {
    const a = makeRow({ totalInstallments: '3' });
    const b = makeRow({ totalInstallments: '6' });
    expect(strategy.groupKeyFor(a)).not.toBe(strategy.groupKeyFor(b));
  });

  it('normaliza totalInstallments numérico ("03" === "3")', () => {
    const a = makeRow({ totalInstallments: '03' });
    const b = makeRow({ totalInstallments: '3' });
    expect(strategy.groupKeyFor(a)).toBe(strategy.groupKeyFor(b));
  });

  it('normaliza caixa e espaços em description/costCenter/unit', () => {
    const a = makeRow({ description: ' Curso X ', costCenter: 'VENDAS', unit: 'sp' });
    const b = makeRow({ description: 'curso x', costCenter: 'vendas', unit: 'SP' });
    expect(strategy.groupKeyFor(a)).toBe(strategy.groupKeyFor(b));
  });
});
