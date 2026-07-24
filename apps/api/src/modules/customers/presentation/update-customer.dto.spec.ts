import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateCustomerDto } from './update-customer.dto';

describe('UpdateCustomerDto', () => {
  it('valida sem erros quando nenhum campo é enviado (todos opcionais)', async () => {
    const errors = await validate(plainToInstance(UpdateCustomerDto, {}));

    expect(errors).toHaveLength(0);
  });

  it('rejeita email inválido', async () => {
    const errors = await validate(plainToInstance(UpdateCustomerDto, { email: 'not-an-email' }));

    expect(errors.some((e) => e.property === 'email')).toBe(true);
  });

  it('rejeita cpfCnpj que não tem 11 nem 14 dígitos', async () => {
    const errors = await validate(plainToInstance(UpdateCustomerDto, { cpfCnpj: '123' }));

    expect(errors.some((e) => e.property === 'cpfCnpj')).toBe(true);
  });

  it('aceita CPF (11 dígitos) e CNPJ (14 dígitos) válidos', async () => {
    const cpfErrors = await validate(plainToInstance(UpdateCustomerDto, { cpfCnpj: '12345678901' }));
    const cnpjErrors = await validate(plainToInstance(UpdateCustomerDto, { cpfCnpj: '12345678000199' }));

    expect(cpfErrors).toHaveLength(0);
    expect(cnpjErrors).toHaveLength(0);
  });

  it('rejeita name vazio quando enviado', async () => {
    const errors = await validate(plainToInstance(UpdateCustomerDto, { name: '' }));

    expect(errors.some((e) => e.property === 'name')).toBe(true);
  });
});
