import { BadRequestException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { CustomerImportRepository } from '../infra/customer-import.repository';
import { isValidEmail, isValidCpfOrCnpj } from '../domain/customer.validators';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SharedCacheService } from '../../../shared/cache/shared-cache.service';

interface ImportRow {
  nome?: string;
  cpf_cnpj?: string;
  email?: string;
  telefone?: string;
  ddi?: string;
  endereco?: string;
  cidade?: string;
  estado?: string;
  cep?: string;
  pais?: string;
  profissao?: string;
  produto?: string;
  etiqueta?: string;
  vendedor?: string;
  observacoes?: string;
  valor_divida?: string | number;
  metodo_pagamento?: string;
  parcelas_originais?: string | number;
  valor_parcela?: string | number;
  data_inicio_inadimplencia?: string;
  parcelas_pagas?: string | number;
}

const normalize = (key: string) =>
  key
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')   // remove acentos
    .replace(/[★✓\*\.]/g, '')          // remove ★ . * ✓
    .replace(/[-\/]/g, '_')            // - e / viram _
    .replace(/\s+/g, '_')              // espaços viram _
    .replace(/_+/g, '_')               // colapsa __ em _
    .replace(/^_|_$/g, '');            // remove _ nas bordas

// Mapeamento de colunas "bonitas" do template para campos internos
const COLUMN_MAP: Record<string, string> = {
  e_mail: 'email',
  valor_da_divida: 'valor_divida',
  valor_da_parcela: 'valor_parcela',
  inic_inadimplencia: 'data_inicio_inadimplencia',
  inicio_inadimplencia: 'data_inicio_inadimplencia',
  data_inicio_inadimplencia: 'data_inicio_inadimplencia',
  metodo_pagamento: 'metodo_pagamento',
  parcelas_originais: 'parcelas_originais',
  parcelas_pagas: 'parcelas_pagas',
};

function resolveKey(raw: string): string {
  const n = normalize(raw);
  return COLUMN_MAP[n] ?? n;
}

function parseNumber(v: any): number | undefined {
  if (v == null || v === '') return undefined;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? undefined : n;
}

const trunc = (s: string | undefined, max: number): string | undefined =>
  s?.substring(0, max) || undefined;

function parseDate(v: any): string | undefined {
  if (!v) return undefined;
  if (typeof v === 'number') {
    const date = XLSX.SSF.parse_date_code(v);
    if (!date) return undefined;
    return `${date.y}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}`;
  }
  const str = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
    const [d, m, y] = str.split('/');
    return `${y}-${m}-${d}`;
  }
  return str || undefined;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

@Injectable()
export class ImportCustomersUseCase {
  constructor(
    private readonly customerImportRepository: CustomerImportRepository,
    private readonly cache: TtlCacheService,
    private readonly sharedCache: SharedCacheService,
  ) {}

  async execute(fileBuffer: Buffer, originalName: string, createdById: string) {
    // ─── Validação do ARQUIVO, antes das linhas ──────────────────────────────
    //
    // A validação por linha já existia; a do arquivo não, e isso produzia três
    // respostas enganosas (medidas em 21/09/2026):
    //
    //   arquivo que não é planilha  → 201 {created:0, skipped:0, errors:[]}
    //   planilha vazia              → 500 "Erro interno do servidor"
    //   planilha sem as colunas     → 201 com "Nome obrigatório" por linha
    //
    // O primeiro é o pior: quem sobe o arquivo errado recebe "importado" e
    // nenhuma pista, indistinguível de uma planilha legitimamente vazia. Um
    // gestor descobriria depois, ao ver que a lista não cresceu.
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(fileBuffer, { type: 'buffer', cellDates: false });
    } catch {
      throw new BadRequestException(
        `Não foi possível ler "${originalName}" como planilha. Envie um arquivo .xlsx, .xls ou .csv.`,
      );
    }

    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) {
      throw new BadRequestException(
        `A planilha "${originalName}" não tem nenhuma aba legível. Envie um arquivo .xlsx, .xls ou .csv.`,
      );
    }

    // Lê todas as linhas como arrays para detectar onde ficam os cabeçalhos reais
    const allRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    const linhasComConteudo = allRows.filter((row) =>
      Array.isArray(row) && row.some((c: any) => String(c ?? '').trim() !== ''),
    );
    if (linhasComConteudo.length === 0) {
      throw new BadRequestException(`A planilha "${originalName}" está vazia.`);
    }

    // Encontra a primeira linha que contém "nome" (ou variações) — pode ser linha 1 ou linha 4
    let headerRowIndex = -1;
    for (let i = 0; i < Math.min(allRows.length, 10); i++) {
      const normalized = (allRows[i] ?? []).map((c: any) => normalize(String(c)));
      if (normalized.includes('nome') || normalized.some((c: string) => c.startsWith('cpf'))) {
        headerRowIndex = i;
        break;
      }
    }

    // Antes, quando nenhuma linha tinha cabeçalho reconhecível, o índice ficava
    // em 0 e a primeira linha de dados era lida como cabeçalho — daí o
    // "Nome obrigatório" em arquivo que nem coluna de nome tinha. Falhar aqui
    // diz o que está errado de verdade.
    if (headerRowIndex === -1) {
      throw new BadRequestException(
        `Não encontrei as colunas esperadas em "${originalName}". ` +
          'A planilha precisa ter uma linha de cabeçalho com "nome" e "cpf_cnpj" ' +
          '(nas 10 primeiras linhas do arquivo).',
      );
    }

    const headers = allRows[headerRowIndex].map((c: any) => resolveKey(String(c)));
    const dataRows = allRows.slice(headerRowIndex + 1).filter(row =>
      row.some((c: any) => String(c).trim() !== ''),
    );

    const results = { created: 0, skipped: 0, errors: [] as { row: number; reason: string }[] };

    for (let i = 0; i < dataRows.length; i++) {
      const rowNum = headerRowIndex + i + 2;
      const entry: ImportRow = {};
      headers.forEach((h, idx) => {
        if (h) (entry as any)[h] = dataRows[i][idx] ?? '';
      });

      const nome = String(entry.nome ?? '').trim();
      const cpfCnpj = String(entry.cpf_cnpj ?? '').trim().replace(/[.\-\/]/g, '');
      const email = String(entry.email ?? '').trim() || undefined;

      if (!nome) {
        results.errors.push({ row: rowNum, reason: 'Nome obrigatório' });
        continue;
      }
      if (!cpfCnpj) {
        results.errors.push({ row: rowNum, reason: 'CPF/CNPJ obrigatório' });
        continue;
      }
      if (!isValidCpfOrCnpj(cpfCnpj)) {
        results.errors.push({ row: rowNum, reason: 'CPF/CNPJ inválido' });
        continue;
      }
      if (email && !isValidEmail(email)) {
        results.errors.push({ row: rowNum, reason: 'Email inválido' });
        continue;
      }

      const totalAmount = parseNumber(entry.valor_divida);
      const installmentAmount = parseNumber(entry.valor_parcela);
      const totalInstallments = Math.max(1, Math.round(parseNumber(entry.parcelas_originais) ?? 1));
      const paidInstallments = Math.max(0, Math.round(parseNumber(entry.parcelas_pagas) ?? 0));
      const startDateStr = parseDate(entry.data_inicio_inadimplencia);
      const startDate = startDateStr ? new Date(startDateStr) : new Date();
      const perInstallmentAmount = installmentAmount ?? (totalAmount != null ? totalAmount / totalInstallments : 0);

      const installments = Array.from({ length: totalInstallments }, (_, idx) => {
        const isPaid = idx < paidInstallments;
        const dueDate = addMonths(startDate, idx);
        return {
          sequenceNumber: idx + 1,
          dueDate,
          amount: perInstallmentAmount,
          status: (isPaid ? 'PAID' : 'PENDING') as 'PAID' | 'PENDING',
          paidAmount: isPaid ? perInstallmentAmount : undefined,
          paidAt: isPaid ? dueDate : undefined,
        };
      });

      try {
        await this.customerImportRepository.createCustomerWithFinancialTitle({
          name: trunc(nome, 255)!,
          cpfCnpj: trunc(cpfCnpj, 30)!,
          email: trunc(email, 255),
          phone: trunc(String(entry.telefone ?? '').trim() || undefined, 30),
          ddi: trunc(String(entry.ddi ?? '').trim() || undefined, 10),
          address: trunc(String(entry.endereco ?? '').trim() || undefined, 500),
          city: trunc(String(entry.cidade ?? '').trim() || undefined, 100),
          state: trunc(String(entry.estado ?? '').trim() || undefined, 100),
          zipCode: trunc(String(entry.cep ?? '').trim() || undefined, 20),
          country: trunc(String(entry.pais ?? '').trim() || undefined, 100),
          profession: trunc(String(entry.profissao ?? '').trim() || undefined, 255),
          tag: trunc(String(entry.etiqueta ?? '').trim() || undefined, 100),
          seller: trunc(String(entry.vendedor ?? '').trim() || undefined, 255),
          notes: trunc(String(entry.observacoes ?? '').trim() || undefined, 5000),
          createdById,
          financialTitle: {
            description: trunc(String(entry.produto ?? '').trim() || undefined, 255),
            paymentMethod: String(entry.metodo_pagamento ?? '').trim() || undefined,
            totalInstallments,
            totalAmount,
            installments,
          },
        });
        results.created++;
      } catch (err: any) {
        if (err?.code === 'P2002') {
          results.skipped++;
        } else {
          results.errors.push({ row: rowNum, reason: 'Erro ao importar registro' });
        }
      }
    }

    if (results.created > 0) {
      this.cache.invalidate('customers-all');
      // `void`: invalidar cache nao pode atrasar nem derrubar a mutacao que
    // acabou de ser gravada (o servico ja engole e loga os proprios erros).
    void this.sharedCache.invalidate('dashboard-stats');
    }

    return results;
  }
}
