import { BadRequestException } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { ImportCustomersUseCase } from './import-customers.use-case';
import { CustomerImportRepository } from '../infra/customer-import.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SharedCacheService } from '../../../shared/cache/shared-cache.service';

/**
 * Gera CPF com dígito verificador válido — a validação do use case recusa
 * qualquer sequência inventada (11111111111 e afins), e usar um CPF inválido
 * aqui faria o teste medir a rejeição em vez do caminho que ele quer cobrir.
 */
function cpfValido(semente: number): string {
  const base = String(semente).padStart(9, '0').slice(-9).split('').map(Number);
  const digito = (nums: number[]) => {
    const peso = nums.length + 1;
    const soma = nums.reduce((acc, n, i) => acc + n * (peso - i), 0);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  const d1 = digito(base);
  const d2 = digito([...base, d1]);
  return [...base, d1, d2].join('');
}

function planilha(linhas: unknown[][]): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(linhas as any), 'Plan1');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function makeUseCase() {
  // O repositorio expoe um unico metodo: createCustomerWithFinancialTitle,
  // que cria cliente e titulo na mesma transacao.
  const criar = jest
    .fn()
    .mockImplementation((data: any) => Promise.resolve({ id: 'cli-1', ...data }));
  const repo = { createCustomerWithFinancialTitle: criar } as unknown as CustomerImportRepository;
  return {
    useCase: new ImportCustomersUseCase(
      repo,
      new TtlCacheService(),
      { invalidate: jest.fn().mockResolvedValue(undefined) } as unknown as SharedCacheService,
    ),
    criar,
  };
}

describe('ImportCustomersUseCase — validação do arquivo', () => {
  /**
   * Regressão dos três comportamentos enganosos medidos em 21/09/2026:
   * arquivo não-planilha respondia 201 com relatório vazio, planilha vazia
   * derrubava com 500, e planilha sem as colunas respondia 201 acusando
   * "Nome obrigatório" — todos indistinguíveis de uma importação legítima
   * que não trouxe ninguém.
   */
  it('recusa arquivo que não é planilha, nomeando o arquivo', async () => {
    const { useCase } = makeUseCase();
    const lixo = Buffer.from('isto nao e uma planilha, e texto puro');

    await expect(useCase.execute(lixo, 'fake.xlsx', 'usr-1')).rejects.toThrow(BadRequestException);
    await expect(useCase.execute(lixo, 'fake.xlsx', 'usr-1')).rejects.toThrow(/fake\.xlsx/);
  });

  it('recusa planilha vazia em vez de estourar 500', async () => {
    const { useCase } = makeUseCase();

    await expect(useCase.execute(planilha([[]]), 'vazia.xlsx', 'usr-1')).rejects.toThrow(
      /vazia/i,
    );
  });

  it('recusa planilha que só tem linhas em branco', async () => {
    const { useCase } = makeUseCase();

    await expect(
      useCase.execute(planilha([['', ''], ['', '']]), 'brancos.xlsx', 'usr-1'),
    ).rejects.toThrow(/vazia/i);
  });

  it('recusa planilha sem coluna de nome ou cpf, dizendo quais colunas espera', async () => {
    const { useCase } = makeUseCase();
    const semCabecalho = planilha([
      ['coluna a', 'coluna b'],
      ['valor 1', 'valor 2'],
    ]);

    await expect(useCase.execute(semCabecalho, 'errada.xlsx', 'usr-1')).rejects.toThrow(
      /cpf_cnpj/,
    );
  });

  it('não confunde cabeçalho ausente com primeira linha de dados', async () => {
    const { useCase, criar } = makeUseCase();

    await expect(
      useCase.execute(planilha([['a'], ['Maria']]), 'errada.xlsx', 'usr-1'),
    ).rejects.toThrow(BadRequestException);
    expect(criar).not.toHaveBeenCalled();
  });
});

describe('ImportCustomersUseCase — caminho válido', () => {
  it('importa linhas com acentuação preservada', async () => {
    const { useCase, criar } = makeUseCase();
    const arquivo = planilha([
      ['nome', 'cpf_cnpj', 'email'],
      ['João da Conceição', cpfValido(123456789), 'joao@teste.local'],
      ['Antônio Müller', cpfValido(987654321), 'antonio@teste.local'],
    ]);

    const r = await useCase.execute(arquivo, 'clientes.xlsx', 'usr-1');

    expect(r.created).toBe(2);
    expect(r.errors).toEqual([]);
    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'João da Conceição' }),
    );
    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Antônio Müller' }),
    );
  });

  // O template real vem com título e data antes do cabeçalho.
  it('acha o cabeçalho quando ele não está na primeira linha', async () => {
    const { useCase, criar } = makeUseCase();
    const arquivo = planilha([
      ['Relatório de inadimplentes'],
      ['gerado em 21/09/2026'],
      [''],
      ['nome', 'cpf_cnpj'],
      ['Maria Deslocada', cpfValido(555444333)],
    ]);

    const r = await useCase.execute(arquivo, 'deslocado.xlsx', 'usr-1');

    expect(r.created).toBe(1);
    expect(criar).toHaveBeenCalledWith(expect.objectContaining({ name: 'Maria Deslocada' }));
  });

  it('reporta o número da linha real ao rejeitar, contando o deslocamento do cabeçalho', async () => {
    const { useCase } = makeUseCase();
    const arquivo = planilha([
      ['titulo'],
      [''],
      ['nome', 'cpf_cnpj'],
      ['', cpfValido(111222333)],
      ['Sem Documento', ''],
    ]);

    const r = await useCase.execute(arquivo, 'mistas.xlsx', 'usr-1');

    expect(r.created).toBe(0);
    expect(r.errors).toEqual([
      { row: 4, reason: 'Nome obrigatório' },
      { row: 5, reason: 'CPF/CNPJ obrigatório' },
    ]);
  });

  it('recusa CPF com dígito verificador inválido', async () => {
    const { useCase } = makeUseCase();
    const arquivo = planilha([
      ['nome', 'cpf_cnpj'],
      ['Documento Falso', '11111111111'],
    ]);

    const r = await useCase.execute(arquivo, 'cpf.xlsx', 'usr-1');

    expect(r.created).toBe(0);
    expect(r.errors[0].reason).toMatch(/CPF|CNPJ/i);
  });
});
