import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateNegotiationDto } from '../presentation/create-negotiation.dto';

describe('CreateNegotiationDto — validação de campos', () => {

  const validBase = {
    customerId: '550e8400-e29b-41d4-a716-446655440000',
    originalAmount: 5000,
    proposedAmount: 3500,
  };

  function toDto(data: object) {
    return plainToInstance(CreateNegotiationDto, { ...validBase, ...data });
  }

  async function errorsFor(data: object) {
    return validate(toDto(data));
  }

  function hasError(errors: Awaited<ReturnType<typeof errorsFor>>, property: string) {
    return errors.some(e => e.property === property);
  }

  // ── F-14: Enum de status ──────────────────────────────────────────────────

  it('aceita status pendente', async () => {
    const errors = await errorsFor({ status: 'pendente' });
    expect(hasError(errors, 'status')).toBe(false);
  });

  it('aceita status em_andamento', async () => {
    const errors = await errorsFor({ status: 'em_andamento' });
    expect(hasError(errors, 'status')).toBe(false);
  });

  it('aceita status acordado', async () => {
    const errors = await errorsFor({ status: 'acordado' });
    expect(hasError(errors, 'status')).toBe(false);
  });

  it('aceita status cancelado', async () => {
    const errors = await errorsFor({ status: 'cancelado' });
    expect(hasError(errors, 'status')).toBe(false);
  });

  it('aceita status concluido', async () => {
    const errors = await errorsFor({ status: 'concluido' });
    expect(hasError(errors, 'status')).toBe(false);
  });

  it('rejeita status com valor arbitrário', async () => {
    const errors = await errorsFor({ status: 'INVALID_STATUS' });
    expect(hasError(errors, 'status')).toBe(true);
  });

  it('rejeita status em caixa alta (PENDING)', async () => {
    const errors = await errorsFor({ status: 'PENDING' });
    expect(hasError(errors, 'status')).toBe(true);
  });

  it('aceita status undefined (campo opcional)', async () => {
    const errors = await errorsFor({ status: undefined });
    expect(hasError(errors, 'status')).toBe(false);
  });

  // ── F-13: discountPercent entre 0 e 100 ──────────────────────────────────

  it('aceita discountPercent igual a 0', async () => {
    const errors = await errorsFor({ discountPercent: 0 });
    expect(hasError(errors, 'discountPercent')).toBe(false);
  });

  it('aceita discountPercent igual a 100', async () => {
    const errors = await errorsFor({ discountPercent: 100 });
    expect(hasError(errors, 'discountPercent')).toBe(false);
  });

  it('aceita discountPercent de 35.5', async () => {
    const errors = await errorsFor({ discountPercent: 35.5 });
    expect(hasError(errors, 'discountPercent')).toBe(false);
  });

  it('rejeita discountPercent negativo', async () => {
    const errors = await errorsFor({ discountPercent: -1 });
    expect(hasError(errors, 'discountPercent')).toBe(true);
  });

  it('rejeita discountPercent maior que 100', async () => {
    const errors = await errorsFor({ discountPercent: 100.01 });
    expect(hasError(errors, 'discountPercent')).toBe(true);
  });

  it('rejeita discountPercent de 200', async () => {
    const errors = await errorsFor({ discountPercent: 200 });
    expect(hasError(errors, 'discountPercent')).toBe(true);
  });

  // ── Campos obrigatórios ───────────────────────────────────────────────────

  it('rejeita payload sem customerId', async () => {
    const errors = await validate(plainToInstance(CreateNegotiationDto, {
      originalAmount: 1000,
      proposedAmount: 800,
    }));
    expect(hasError(errors, 'customerId')).toBe(true);
  });

  it('rejeita customerId com formato inválido (não UUID)', async () => {
    const errors = await errorsFor({ customerId: 'nao-e-uuid' });
    expect(hasError(errors, 'customerId')).toBe(true);
  });

  it('rejeita proposedAmount negativo', async () => {
    const errors = await errorsFor({ proposedAmount: -100 });
    expect(hasError(errors, 'proposedAmount')).toBe(true);
  });

  it('rejeita originalAmount negativo', async () => {
    const errors = await errorsFor({ originalAmount: -1 });
    expect(hasError(errors, 'originalAmount')).toBe(true);
  });

  it('rejeita plannedInstallments igual a zero', async () => {
    const errors = await errorsFor({ plannedInstallments: 0 });
    expect(hasError(errors, 'plannedInstallments')).toBe(true);
  });

  it('aceita plannedInstallments igual a 1', async () => {
    const errors = await errorsFor({ plannedInstallments: 1 });
    expect(hasError(errors, 'plannedInstallments')).toBe(false);
  });
});
