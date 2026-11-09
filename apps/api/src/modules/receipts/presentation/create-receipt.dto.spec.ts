import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateReceiptDto } from './create-receipt.dto';

// Observação de quem envia o comprovante (09/11/2026).
describe('CreateReceiptDto — observação', () => {
  const base = {
    negotiationId: '550e8400-e29b-41d4-a716-446655440000',
    fileUrl: 'data:application/pdf;base64,AAAA',
    fileName: 'comprovante.pdf',
  };
  const toDto = (data: object) => plainToInstance(CreateReceiptDto, { ...base, ...data });
  const notesErrors = async (data: object) => (await validate(toDto(data))).filter((e) => e.property === 'notes');

  it('é opcional', async () => {
    expect(await notesErrors({})).toHaveLength(0);
  });

  it('aceita até 1000 caracteres e tira os espaços das pontas', async () => {
    const dto = toDto({ notes: `  ${'x'.repeat(1000)} ` });
    expect(dto.notes).toBe('x'.repeat(1000));
    expect((await validate(dto)).filter((e) => e.property === 'notes')).toHaveLength(0);
  });

  it('rejeita acima de 1000 caracteres, com mensagem em português', async () => {
    const erros = await notesErrors({ notes: 'x'.repeat(1001) });
    expect(erros).toHaveLength(1);
    expect(Object.values(erros[0].constraints ?? {})).toContain('A observação pode ter no máximo 1000 caracteres.');
  });

  it('só espaços vira "sem observação"', async () => {
    expect(toDto({ notes: '  \n ' }).notes).toBeUndefined();
  });

  it('rejeita observação que não é texto', async () => {
    expect(await notesErrors({ notes: 123 })).toHaveLength(1);
  });
});
