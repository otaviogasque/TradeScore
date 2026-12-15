import {
  attachByStudentName,
  attachUpcomingInstallments,
  personNameKey,
  sameStudentName,
  studentDisplayName,
} from './upcoming-installments';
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

  // 09/11/2026 (caso real): aluna com plano de 15x vindo de renegociação aparecia
  // só com as 2 vencidas. Em `inadimplentes` o cliente vem com o nome puro; em
  // `parcelas_recebimento`, anotado. A descrição carrega a anotação nas duas.
  describe('nome gravado diferente nas duas tabelas', () => {
    const vencida = row({ customerName: 'Maria Souza', description: 'Maria Souza - renegociação', totalInstallments: '15' });

    it('cliente anotado só no cronograma: a futura encaixa, no mesmo título, com o nome da dívida', () => {
      const f = futura({ customerName: 'Maria Souza - renegociação', description: 'Maria Souza - renegociação', totalInstallments: '15' });
      const r = attachUpcomingInstallments([vencida], [f]);

      expect(r).toMatchObject({ unmatched: 0, ambiguous: 0 });
      expect(r.attached).toHaveLength(1);
      expect(r.attached[0].customerName).toBe('Maria Souza');

      const { groups } = groupInadimplenteRows([vencida, ...r.attached]);
      expect(groups).toHaveLength(1);
      expect(groups[0].customerIdentity.name).toBe('Maria Souza');
    });

    it.each([
      ['complemento entre parênteses só na vencida', 'Maria Souza (ex-aluna)', 'Maria Souza'],
      ['uma letra de diferença em nome completo', 'Maria Aparecida Sousa', 'Maria Aparecida Souza'],
    ])('%s: encaixa pela descrição', (_caso, nomeVencida, nomeFutura) => {
      const r = attachUpcomingInstallments(
        [row({ customerName: nomeVencida, description: 'Maria Souza' })],
        [futura({ customerName: nomeFutura, description: 'Maria Souza' })],
      );
      expect(r.attached).toHaveLength(1);
    });

    it('mesma descrição genérica, mas outra pessoa: fica de fora (aluno em dia não cai na dívida de outro)', () => {
      const generica = row({ customerName: 'Maria Souza', description: 'Curso X' });
      const r = attachUpcomingInstallments([generica], [futura({ customerName: 'João Pereira', description: 'Curso X' })]);
      expect(r).toMatchObject({ attached: [], nameMismatch: 1 });
    });

    it('descrição diferente continua de fora (outra dívida)', () => {
      const r = attachUpcomingInstallments([vencida], [futura({ description: 'Maria Souza', totalInstallments: '15' })]);
      expect(r).toMatchObject({ attached: [], unmatched: 1 });
    });

    it('total de parcelas diferente continua de fora (a renegociação NOVA não entra na dívida antiga)', () => {
      const r = attachUpcomingInstallments([vencida], [futura({ description: 'Maria Souza - renegociação', totalInstallments: '23' })]);
      expect(r).toMatchObject({ attached: [], unmatched: 1 });
    });
  });
});

describe('sameStudentName / personNameKey', () => {
  it.each([
    ['ROSA MARIA LIMA', 'Rosa Maria Lima - renegociação'],
    ['Rosa Maria Lima', 'Rosa Maria Lima -renegociação'],
    ['Rosa Maria Lima', 'Rosa Maria Lima - upgrade - renegociação'],
    ['Rosa Maria Lima (ex-aluna 2022)', 'Rosa Maria Lima'],
    ['José Antônio Melo', 'Jose Antonio Melo'],
    ['Rosa Maria Lima', 'Rosa Mariaa Lima'],
  ])('mesma pessoa: "%s" ~ "%s"', (a, b) => {
    expect(sameStudentName(a, b)).toBe(true);
  });

  it.each([
    ['Rosa Maria Lima', 'João Pereira'],
    ['Ana Lima', 'Ana Lira'], // nome curto: não tolera diferença
    ['Rosa Maria Lima', ''],
    [null, 'Rosa Maria Lima'],
  ])('pessoas diferentes ou sem nome: "%s" x "%s"', (a, b) => {
    expect(sameStudentName(a, b)).toBe(false);
  });

  it('hífen sem espaço faz parte do nome (Maria-Clara)', () => {
    expect(personNameKey('Maria-Clara Souza - renegociação')).toBe('maria-clara souza');
  });
});

// 13/11/2026: carregar os alunos ATIVOS que não estão em `inadimplentes`.
describe('attachByStudentName', () => {
  const emDia = (o: Partial<InadimplenteSourceRow> = {}) =>
    futura({ id: 'e1', customerName: 'Carla Nunes - renegociação', description: 'Carla Nunes', costCenter: 'Aldeia 0225ALD', unit: 'Aldeia', ...o });

  it('nome de um único aluno do banco: herda e-mail, telefone e o id do cadastro', () => {
    const { attached, matchedExisting } = attachByStudentName(
      [emDia()],
      [{ customerId: 'cst-9', name: 'Carla Nunes', email: 'carla@ex.com', phone: null }],
    );
    expect(matchedExisting).toBe(1);
    expect(attached[0]).toMatchObject({
      customerId: 'cst-9', customerName: 'Carla Nunes', email: 'carla@ex.com', daysOverdue: 0, loadedAt: null,
    });
  });

  it('aluno do banco sem e-mail nem telefone: cai no mesmo cadastro pelo id', () => {
    const { attached } = attachByStudentName([emDia()], [{ customerId: 'cst-7', name: 'CARLA NUNES', email: null, phone: null }]);
    expect(attached[0]).toMatchObject({ customerId: 'cst-7', customerName: 'CARLA NUNES', email: null, phone: null });

    const { groups } = groupInadimplenteRows(attached);
    expect(groups[0].customerIdentity.customerId).toBe('cst-7');
  });

  it('homônimos conhecidos: fica de fora', () => {
    const r = attachByStudentName(
      [emDia()],
      [
        { customerId: 'a', name: 'Carla Nunes', email: 'a@ex.com', phone: null },
        { customerId: 'b', name: 'Carla Nunes', email: 'b@ex.com', phone: null },
      ],
    );
    expect(r).toMatchObject({ attached: [], ambiguous: 1 });
  });

  it('mesmo aluno no banco e em inadimplentes não é homônimo', () => {
    const r = attachByStudentName(
      [emDia()],
      [
        { customerId: null, name: 'Carla Nunes', email: 'CARLA@ex.com', phone: null },
        { customerId: 'cst-9', name: 'Carla Nunes', email: 'carla@ex.com', phone: null },
      ],
    );
    expect(r.ambiguous).toBe(0);
    expect(r.attached[0].customerId).toBe('cst-9');
  });

  // 14/12/2026: cadastro sem contato criado pelo sync a partir da linha vencida
  // sem contato. Eram contados como dois alunos e a parcela a vencer ficava de fora.
  it('linha vencida e o cadastro criado a partir dela (ambos sem contato) são o mesmo aluno', () => {
    const r = attachByStudentName(
      [emDia({ amount: 598 })],
      [
        { customerId: 'cst-1', name: 'Carla Nunes', email: null, phone: null },
        { customerId: 'cst-1', name: 'CARLA NUNES', email: null, phone: null },
      ],
    );
    expect(r).toMatchObject({ ambiguous: 0, matchedExisting: 1 });
    expect(r.attached[0].customerId).toBe('cst-1');
  });

  it('linha vencida com e-mail importada num cadastro sem contato: mesmo aluno, fica o cadastro', () => {
    const r = attachByStudentName(
      [emDia()],
      [
        { customerId: 'cst-1', name: 'Carla Nunes', email: null, phone: null },
        { customerId: 'cst-1', name: 'Carla Nunes', email: 'carla@ex.com', phone: null },
      ],
    );
    expect(r.ambiguous).toBe(0);
    expect(r.attached[0].customerId).toBe('cst-1');
  });

  it('linha vencida ainda sem cadastro e um cadastro sem contato: continua homônimo', () => {
    const r = attachByStudentName(
      [emDia()],
      [
        { customerId: 'cst-1', name: 'Carla Nunes', email: null, phone: null },
        { customerId: null, name: 'Carla Nunes', email: null, phone: null },
      ],
    );
    expect(r).toMatchObject({ attached: [], ambiguous: 1 });
  });

  it('dois cadastros sem contato com o mesmo nome continuam homônimos, mesmo com linha vencida de um deles', () => {
    const r = attachByStudentName(
      [emDia()],
      [
        { customerId: 'cst-1', name: 'Carla Nunes', email: null, phone: null },
        { customerId: 'cst-2', name: 'Carla Nunes', email: null, phone: null },
        { customerId: 'cst-1', name: 'Carla Nunes', email: null, phone: null },
      ],
    );
    expect(r).toMatchObject({ attached: [], ambiguous: 1 });
  });

  it('aluno novo: entra só com o nome limpo, e as dívidas dele caem no mesmo cadastro', () => {
    const r = attachByStudentName(
      [emDia(), emDia({ id: 'e2', customerName: 'Carla Nunes (Aldeia)', costCenter: 'Outro curso' })],
      [],
    );
    expect(r.newStudents).toBe(2);
    expect(r.attached.map((row) => [row.customerName, row.email, row.customerId])).toEqual([
      ['Carla Nunes', null, null],
      ['Carla Nunes', null, null],
    ]);
    const { groups } = groupInadimplenteRows(r.attached);
    expect(groups).toHaveLength(2);
    expect(new Set(groups.map((g) => g.groupKey.split('|')[0]))).toEqual(new Set(['name:carla nunes']));
    expect(groups.every((g) => g.installments.every((i) => i.status === 'PENDING'))).toBe(true);
  });

  it('linha sem nome é ignorada', () => {
    expect(attachByStudentName([emDia({ customerName: '  ' })], []).attached).toEqual([]);
  });
});

describe('studentDisplayName', () => {
  it('tira a anotação do financeiro e os parênteses, preservando caixa e acento', () => {
    expect(studentDisplayName('José  Antônio (Tribo) - pgto parcela 10-09-2026')).toBe('José Antônio');
  });
});
