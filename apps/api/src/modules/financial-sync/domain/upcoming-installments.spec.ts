import { attachUpcomingInstallments } from './upcoming-installments';
import { InadimplenteSourceRow } from './inadimplente-source-row';
import { groupInadimplenteRows } from './financial-sync.mapper';

function row(o: Partial<InadimplenteSourceRow> = {}): InadimplenteSourceRow {
  return {
    id: 'r1', realId: null, dueDate: '2026-09-01', daysOverdue: 30, customerName: 'Maria Souza',
    description: 'Maria Souza', paymentMethod: 'BOLETO BANCÁRIO', costCenter: '0523 Mem', unit: 'Tribo',
    installmentNumber: '1', totalInstallments: '3', amount: 500, amountCents: 50000, isWrittenOff: 0,
    profile: 'beto', email: 'maria@ex.com', phone: '11999990000', loadedAt: '2026-10-05T10:00:00Z',
    ...o,
  };
}
// Como vem de parcelas_recebimento: sem e-mail, telefone, dias de atraso nem distrato.
const futura = (o: Partial<InadimplenteSourceRow> = {}) =>
  row({ id: 'f2', installmentNumber: '2', dueDate: '2026-11-01', daysOverdue: 0, email: null, phone: null, isWrittenOff: null, ...o });

describe('attachUpcomingInstallments', () => {
  it('herda a identidade da dívida vencida e cai no mesmo título do agrupamento', () => {
    const vencidas = [row()];
    const { attached } = attachUpcomingInstallments(vencidas, [futura(), futura({ id: 'f3', installmentNumber: '3', dueDate: '2026-12-01' })]);

    expect(attached).toHaveLength(2);
    expect(attached[0]).toMatchObject({ email: 'maria@ex.com', phone: '11999990000', daysOverdue: 0, loadedAt: null });

    const { groups } = groupInadimplenteRows([...vencidas, ...attached]);
    expect(groups).toHaveLength(1);
    expect(groups[0].installments.map((i) => [i.sequenceNumber, i.status])).toEqual([
      [1, 'OVERDUE'], [2, 'PENDING'], [3, 'PENDING'],
    ]);
  });

  it('a linha vencida continua sendo a canônica do título (dados da dívida)', () => {
    const { attached } = attachUpcomingInstallments([row({ paymentMethod: 'Boleto' })], [futura({ paymentMethod: 'Outro' })]);
    const { groups } = groupInadimplenteRows([row({ paymentMethod: 'Boleto' }), ...attached]);
    expect(groups[0].title.paymentMethod).toBe('Boleto');
  });

  it('aluno em dia (sem dívida vencida igual) fica de fora', () => {
    const r = attachUpcomingInstallments([row()], [futura({ costCenter: '0999 Outro' })]);
    expect(r).toMatchObject({ attached: [], unmatched: 1 });
  });

  // Dois alunos homônimos com a mesma dívida: não dá para saber de quem é.
  it('homônimos com a mesma dívida: fica de fora em vez de arriscar o aluno errado', () => {
    const r = attachUpcomingInstallments(
      [row(), row({ id: 'r9', email: 'outra.maria@ex.com', phone: '11888880000' })],
      [futura()],
    );
    expect(r).toMatchObject({ attached: [], ambiguous: 1 });
  });

  it('parcela que já veio como vencida nesta carga não entra de novo', () => {
    const r = attachUpcomingInstallments([row({ id: 'x1' })], [futura({ id: 'x1' })]);
    expect(r.attached).toEqual([]);
  });

  it('compara sem caixa e sem espaços nas pontas, e total de parcelas como número', () => {
    const r = attachUpcomingInstallments(
      [row({ customerName: 'Maria Souza', totalInstallments: '03' })],
      [futura({ customerName: '  MARIA SOUZA ', totalInstallments: '3' })],
    );
    expect(r.attached).toHaveLength(1);
  });
});
