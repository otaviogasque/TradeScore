import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateNegotiationDto } from '../presentation/create-negotiation.dto';

describe('CreateNegotiationDto — validação de campos', () => {

  const validBase = {
    customerId: '550e8400-e29b-41d4-a716-446655440000',
    installmentIds: ['4a9a7f0e-8f8a-4c8e-9b0a-1c2d3e4f5061'],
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

  // VULN-007 (02/10/2026): só `pendente`. Os outros quatro eram aceitos e
  // `concluido` encerrava a dívida sem cobrança nem pagamento.
  it.each(['em_andamento', 'acordado', 'cancelado', 'concluido'])('rejeita status %s na criação', async (status) => {
    const errors = await errorsFor({ status });
    expect(hasError(errors, 'status')).toBe(true);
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
      installmentIds: ['4a9a7f0e-8f8a-4c8e-9b0a-1c2d3e4f5061'],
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

  // ── installmentIds: parcelas cobertas pela negociação ─────────────────────

  it('rejeita payload sem installmentIds', async () => {
    const errors = await validate(plainToInstance(CreateNegotiationDto, {
      customerId: '550e8400-e29b-41d4-a716-446655440000',
      proposedAmount: 800,
    }));
    expect(hasError(errors, 'installmentIds')).toBe(true);
  });

  it('rejeita installmentIds vazio', async () => {
    const errors = await errorsFor({ installmentIds: [] });
    expect(hasError(errors, 'installmentIds')).toBe(true);
  });

  it('rejeita installmentIds com item que não é UUID', async () => {
    const errors = await errorsFor({ installmentIds: ['nao-e-uuid'] });
    expect(hasError(errors, 'installmentIds')).toBe(true);
  });

  it('aceita installmentIds com múltiplos UUIDs válidos', async () => {
    const errors = await errorsFor({
      installmentIds: ['4a9a7f0e-8f8a-4c8e-9b0a-1c2d3e4f5061', '4a9a7f0e-8f8a-4c8e-9b0a-1c2d3e4f5062'],
    });
    expect(hasError(errors, 'installmentIds')).toBe(false);
  });

  it('rejeita plannedInstallments igual a zero', async () => {
    const errors = await errorsFor({ plannedInstallments: 0 });
    expect(hasError(errors, 'plannedInstallments')).toBe(true);
  });

  it('aceita plannedInstallments igual a 1', async () => {
    const errors = await errorsFor({ plannedInstallments: 1 });
    expect(hasError(errors, 'plannedInstallments')).toBe(false);
  });

  // ── Observação ao registrar (09/11/2026) ─────────────────────────────────

  it('observação é opcional', async () => {
    expect(hasError(await errorsFor({}), 'notes')).toBe(false);
  });

  it('aceita observação de até 1000 caracteres, tirando os espaços das pontas', async () => {
    const dto = toDto({ notes: `  ${'a'.repeat(1000)}  ` });
    expect(hasError(await validate(dto), 'notes')).toBe(false);
    expect(dto.notes).toBe('a'.repeat(1000));
  });

  it('rejeita observação acima de 1000 caracteres, com mensagem em português', async () => {
    const errors = await errorsFor({ notes: 'a'.repeat(1001) });
    expect(hasError(errors, 'notes')).toBe(true);
    expect(JSON.stringify(errors)).toContain('no máximo 1000 caracteres');
  });

  it('observação só com espaços vira "sem observação"', async () => {
    const dto = toDto({ notes: '   \n  ' });
    expect(dto.notes).toBeUndefined();
    expect(hasError(await validate(dto), 'notes')).toBe(false);
  });
});
