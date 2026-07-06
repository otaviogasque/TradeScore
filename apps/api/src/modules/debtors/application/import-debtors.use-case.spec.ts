import { ImportDebtorsUseCase } from './import-debtors.use-case';
import { DebtorsRepository } from '../infra/debtors.repository';
import * as XLSX from 'xlsx';

function buildXlsx(rows: string[][]): Buffer {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

// Validated externally: CPF 529.982.247-25 and CNPJ 11.222.333/0001-81
const VALID_CPF  = '529.982.247-25';
const VALID_CNPJ = '11.222.333/0001-81';

const HEADERS = ['nome', 'cpf_cnpj', 'email', 'status', 'valor_divida'];

const mockRepo: Partial<DebtorsRepository> = {
  create: jest.fn().mockResolvedValue({ id: 'new-id' }),
};

describe('ImportDebtorsUseCase', () => {
  let useCase: ImportDebtorsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ImportDebtorsUseCase(mockRepo as DebtorsRepository);
  });

  // ─── CPF/CNPJ checksum ──────────────────────────────────────────────────────

  it('aceita CPF com checksum válido e cria o registro', async () => {
    const buf = buildXlsx([HEADERS, ['João Silva', VALID_CPF, '', 'ativo', '1000']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.created).toBe(1);
    expect(result.errors).toHaveLength(0);
  });

  it('rejeita CPF com último dígito errado (checksum falha)', async () => {
    const buf = buildXlsx([HEADERS, ['João Silva', '529.982.247-26', '', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.errors[0]).toMatchObject({ row: 2, reason: 'CPF/CNPJ inválido' });
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  it('rejeita CPF com todos os dígitos iguais (000.000.000-00)', async () => {
    const buf = buildXlsx([HEADERS, ['João Silva', '000.000.000-00', '', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.errors[0]).toMatchObject({ row: 2, reason: 'CPF/CNPJ inválido' });
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  it('aceita CNPJ com checksum válido e cria o registro', async () => {
    const buf = buildXlsx([HEADERS, ['Empresa LTDA', VALID_CNPJ, '', 'ativo', '5000']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.created).toBe(1);
    expect(result.errors).toHaveLength(0);
  });

  it('rejeita CNPJ com último dígito errado (checksum falha)', async () => {
    const buf = buildXlsx([HEADERS, ['Empresa LTDA', '11.222.333/0001-82', '', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.errors[0]).toMatchObject({ row: 2, reason: 'CPF/CNPJ inválido' });
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  // ─── Email validation ────────────────────────────────────────────────────────

  it('aceita linha com email vazio (campo opcional)', async () => {
    const buf = buildXlsx([HEADERS, ['João Silva', VALID_CPF, '', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.errors).toHaveLength(0);
    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: undefined }),
    );
  });

  it('aceita linha com email válido e o passa ao repositório', async () => {
    const buf = buildXlsx([HEADERS, ['João Silva', VALID_CPF, 'joao@empresa.com.br', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.errors).toHaveLength(0);
    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'joao@empresa.com.br' }),
    );
  });

  it('rejeita email sem arroba (formato inválido)', async () => {
    const buf = buildXlsx([HEADERS, ['João Silva', VALID_CPF, 'nao-e-um-email', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.errors[0]).toMatchObject({ row: 2, reason: 'Email inválido' });
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  // ─── Sanitização de erro interno de DB ──────────────────────────────────────

  it('não expõe mensagem interna do DB quando repositório lança erro desconhecido', async () => {
    (mockRepo.create as jest.Mock).mockRejectedValueOnce(
      Object.assign(new Error('connection to host "db.internal.corp" failed'), { code: 'P2999' }),
    );
    const buf = buildXlsx([HEADERS, ['João Silva', VALID_CPF, '', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.errors[0].reason).toBe('Erro ao importar registro');
    expect(result.errors[0].reason).not.toContain('db.internal');
  });

  // ─── Campos obrigatórios ─────────────────────────────────────────────────────

  it('retorna erro quando nome está vazio', async () => {
    const buf = buildXlsx([HEADERS, ['', VALID_CPF, '', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.errors[0]).toMatchObject({ row: 2, reason: 'Nome obrigatório' });
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  it('retorna erro quando CPF/CNPJ está vazio', async () => {
    const buf = buildXlsx([HEADERS, ['João Silva', '', '', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.errors[0]).toMatchObject({ row: 2, reason: 'CPF/CNPJ obrigatório' });
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  // ─── Duplicata (P2002) ───────────────────────────────────────────────────────

  it('conta duplicata (P2002) como skipped, sem erro', async () => {
    (mockRepo.create as jest.Mock).mockRejectedValueOnce(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }),
    );
    const buf = buildXlsx([HEADERS, ['João Silva', VALID_CPF, '', 'ativo', '']]);
    const result = await useCase.execute(buf, 'planilha.xlsx', 'usr-001');
    expect(result.skipped).toBe(1);
    expect(result.errors).toHaveLength(0);
  });
});
