import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateDebtorDto } from '../presentation/create-debtor.dto';

describe('CreateDebtorDto — validação de campos', () => {

  const validBase = {
    name: 'João Silva',
    cpfCnpj: '52998224725',
    totalDebt: 1500.00,
  };

  function toDto(data: object) {
    return plainToInstance(CreateDebtorDto, { ...validBase, ...data });
  }

  async function errorsFor(data: object) {
    return validate(toDto(data));
  }

  function hasError(errors: Awaited<ReturnType<typeof errorsFor>>, property: string) {
    return errors.some(e => e.property === property);
  }

  // ── F-02: CPF/CNPJ ─────────────────────────────────────────────────────────

  it('aceita CPF válido com 11 dígitos', async () => {
    const errors = await errorsFor({ cpfCnpj: '52998224725' });
    expect(hasError(errors, 'cpfCnpj')).toBe(false);
  });

  it('aceita CNPJ válido com 14 dígitos', async () => {
    const errors = await errorsFor({ cpfCnpj: '11222333000181' });
    expect(hasError(errors, 'cpfCnpj')).toBe(false);
  });

  it('rejeita CPF com menos de 11 dígitos', async () => {
    const errors = await errorsFor({ cpfCnpj: '123' });
    expect(hasError(errors, 'cpfCnpj')).toBe(true);
  });

  it('rejeita CPF com 12 dígitos (tamanho inválido)', async () => {
    const errors = await errorsFor({ cpfCnpj: '529982247251' });
    expect(hasError(errors, 'cpfCnpj')).toBe(true);
  });

  it('rejeita CNPJ com 13 dígitos (tamanho inválido)', async () => {
    const errors = await errorsFor({ cpfCnpj: '1122233300018' });
    expect(hasError(errors, 'cpfCnpj')).toBe(true);
  });

  it('rejeita CPF com letras (apenas dígitos são aceitos)', async () => {
    const errors = await errorsFor({ cpfCnpj: 'abc.def.ghi-jk' });
    expect(hasError(errors, 'cpfCnpj')).toBe(true);
  });

  it('rejeita CPF com pontuação (formato mascarado não é aceito no backend)', async () => {
    const errors = await errorsFor({ cpfCnpj: '529.982.247-25' });
    expect(hasError(errors, 'cpfCnpj')).toBe(true);
  });

  // ── F-08: Payload bomb — MaxLength ────────────────────────────────────────

  it('rejeita notes com mais de 5000 caracteres', async () => {
    const errors = await errorsFor({ notes: 'x'.repeat(5001) });
    expect(hasError(errors, 'notes')).toBe(true);
  });

  it('aceita notes com até 5000 caracteres', async () => {
    const errors = await errorsFor({ notes: 'x'.repeat(5000) });
    expect(hasError(errors, 'notes')).toBe(false);
  });

  it('rejeita address com mais de 500 caracteres', async () => {
    const errors = await errorsFor({ address: 'a'.repeat(501) });
    expect(hasError(errors, 'address')).toBe(true);
  });

  it('rejeita seller com mais de 255 caracteres', async () => {
    const errors = await errorsFor({ seller: 'b'.repeat(256) });
    expect(hasError(errors, 'seller')).toBe(true);
  });

  it('rejeita name com mais de 255 caracteres', async () => {
    const errors = await errorsFor({ name: 'n'.repeat(256) });
    expect(hasError(errors, 'name')).toBe(true);
  });

  // ── F-04: Valores monetários negativos ───────────────────────────────────

  it('rejeita totalDebt negativo', async () => {
    const errors = await errorsFor({ totalDebt: -500 });
    expect(hasError(errors, 'totalDebt')).toBe(true);
  });

  it('aceita totalDebt igual a zero', async () => {
    const errors = await errorsFor({ totalDebt: 0 });
    expect(hasError(errors, 'totalDebt')).toBe(false);
  });

  it('rejeita originalPurchaseAmount negativo', async () => {
    const errors = await errorsFor({ originalPurchaseAmount: -1 });
    expect(hasError(errors, 'originalPurchaseAmount')).toBe(true);
  });

  it('rejeita installmentAmount negativo', async () => {
    const errors = await errorsFor({ installmentAmount: -0.01 });
    expect(hasError(errors, 'installmentAmount')).toBe(true);
  });

  // ── F-16: E-mail sem formato correto ─────────────────────────────────────

  it('rejeita email sem formato correto', async () => {
    const errors = await errorsFor({ email: 'não-é-um-email' });
    expect(hasError(errors, 'email')).toBe(true);
  });

  it('rejeita email sem domínio', async () => {
    const errors = await errorsFor({ email: 'usuario@' });
    expect(hasError(errors, 'email')).toBe(true);
  });

  it('aceita email válido', async () => {
    const errors = await errorsFor({ email: 'usuario@empresa.com.br' });
    expect(hasError(errors, 'email')).toBe(false);
  });

  it('aceita email undefined (campo opcional)', async () => {
    const errors = await errorsFor({ email: undefined });
    expect(hasError(errors, 'email')).toBe(false);
  });

  // ── F-17: paidInstallments ────────────────────────────────────────────────

  it('rejeita paidInstallments negativo', async () => {
    const errors = await errorsFor({ paidInstallments: -5 });
    expect(hasError(errors, 'paidInstallments')).toBe(true);
  });

  it('aceita paidInstallments igual a zero', async () => {
    const errors = await errorsFor({ paidInstallments: 0 });
    expect(hasError(errors, 'paidInstallments')).toBe(false);
  });

  // ── F-05: originalInstallments mínimo 1 ──────────────────────────────────

  it('rejeita originalInstallments igual a zero', async () => {
    const errors = await errorsFor({ originalInstallments: 0 });
    expect(hasError(errors, 'originalInstallments')).toBe(true);
  });

  it('aceita originalInstallments igual a 1', async () => {
    const errors = await errorsFor({ originalInstallments: 1 });
    expect(hasError(errors, 'originalInstallments')).toBe(false);
  });

  // ── Campos obrigatórios ───────────────────────────────────────────────────

  it('rejeita payload sem name', async () => {
    const errors = await validate(plainToInstance(CreateDebtorDto, { cpfCnpj: '52998224725' }));
    expect(hasError(errors, 'name')).toBe(true);
  });

  it('rejeita payload sem cpfCnpj', async () => {
    const errors = await validate(plainToInstance(CreateDebtorDto, { name: 'João' }));
    expect(hasError(errors, 'cpfCnpj')).toBe(true);
  });
});
