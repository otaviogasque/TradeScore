import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateFinancialTitleDto } from './create-financial-title.dto';

function build(overrides: Record<string, unknown> = {}) {
  return plainToInstance(CreateFinancialTitleDto, {
    customerId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    totalInstallments: 2,
    totalAmount: 300,
    installments: [
      { sequenceNumber: 1, dueDate: '2026-01-01', amount: 100 },
      { sequenceNumber: 2, dueDate: '2026-02-01', amount: 200 },
    ],
    ...overrides,
  });
}

describe('CreateFinancialTitleDto', () => {
  it('valida sem erros com um título consistente', async () => {
    const errors = await validate(build());

    expect(errors).toHaveLength(0);
  });

  it('rejeita totalInstallments acima do teto (999)', async () => {
    const errors = await validate(build({ totalInstallments: 1000 }));

    expect(errors.some((e) => e.property === 'totalInstallments')).toBe(true);
  });

  it('rejeita parcela com valor acima do teto (100.000)', async () => {
    const dto = build({
      installments: [{ sequenceNumber: 1, dueDate: '2026-01-01', amount: 100_001 }],
      totalInstallments: 1,
      totalAmount: 100_001,
    });

    const errors = await validate(dto);

    const installmentErrors = errors.find((e) => e.property === 'installments');
    expect(installmentErrors?.children?.[0]?.children?.some((c) => c.property === 'amount')).toBe(true);
  });

  it('rejeita quando a quantidade de parcelas enviadas não bate com totalInstallments', async () => {
    const errors = await validate(build({ totalInstallments: 3 }));

    expect(errors.some((e) => e.property === 'installments')).toBe(true);
  });

  it('rejeita quando a soma das parcelas não bate com totalAmount', async () => {
    const errors = await validate(build({ totalAmount: 999 }));

    expect(errors.some((e) => e.property === 'installments')).toBe(true);
  });

  it('aceita pequena diferença de centavos por arredondamento', async () => {
    const errors = await validate(build({ totalAmount: 300.005 }));

    expect(errors.some((e) => e.property === 'installments')).toBe(false);
  });
});
