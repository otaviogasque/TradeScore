import { Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { DebtorsRepository } from '../infra/debtors.repository';
import { DEBTOR_STATUS_TO_PRISMA } from '../domain/debtors.entity';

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
  status?: string;
  valor_divida?: string | number;
  data_divida?: string;
  valor_compra_original?: string | number;
  data_compra?: string;
  metodo_pagamento?: string;
  parcelas_originais?: string | number;
  valor_parcela?: string | number;
  data_inicio_inadimplencia?: string;
  parcelas_pagas?: string | number;
  juros_acumulados?: string | number;
  multas?: string | number;
}

const normalize = (key: string) =>
  key
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[Ì€-Í¯]/g, '')   // remove acentos
    .replace(/[â˜…âœ“\*\.]/g, '')          // remove â˜… . * âœ“
    .replace(/[-\/]/g, '_')            // - e / viram _
    .replace(/\s+/g, '_')              // espaÃ§os viram _
    .replace(/_+/g, '_')               // colapsa __ em _
    .replace(/^_|_$/g, '');            // remove _ nas bordas

// Mapeamento de colunas "bonitas" do template para campos internos
const COLUMN_MAP: Record<string, string> = {
  e_mail: 'email',
  valor_da_divida: 'valor_divida',
  data_da_divida: 'data_divida',
  valor_compra_orig: 'valor_compra_original',
  data_da_compra: 'data_compra',
  valor_da_parcela: 'valor_parcela',
  inic_inadimplencia: 'data_inicio_inadimplencia',
  inicio_inadimplencia: 'data_inicio_inadimplencia',
  data_inicio_inadimplencia: 'data_inicio_inadimplencia',
  metodo_pagamento: 'metodo_pagamento',
  parcelas_originais: 'parcelas_originais',
  parcelas_pagas: 'parcelas_pagas',
  juros_acumulados: 'juros_acumulados',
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

@Injectable()
export class ImportDebtorsUseCase {
  constructor(private readonly debtorsRepository: DebtorsRepository) {}

  async execute(fileBuffer: Buffer, originalName: string, createdById: string) {
    const workbook = XLSX.read(fileBuffer, { type: 'buffer', cellDates: false });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];

    // LÃª todas as linhas como arrays para detectar onde ficam os cabeÃ§alhos reais
    const allRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    // Encontra a primeira linha que contÃ©m "nome" (ou variaÃ§Ãµes) â€” pode ser linha 1 ou linha 4
    let headerRowIndex = 0;
    for (let i = 0; i < Math.min(allRows.length, 10); i++) {
      const normalized = allRows[i].map((c: any) => normalize(String(c)));
      if (normalized.includes('nome') || normalized.some((c: string) => c.startsWith('cpf'))) {
        headerRowIndex = i;
        break;
      }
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

      if (!nome) {
        results.errors.push({ row: rowNum, reason: 'Nome obrigatÃ³rio' });
        continue;
      }
      if (!cpfCnpj) {
        results.errors.push({ row: rowNum, reason: 'CPF/CNPJ obrigatÃ³rio' });
        continue;
      }

      const statusKey = String(entry.status ?? '').trim().toLowerCase();
      const prismaStatus = DEBTOR_STATUS_TO_PRISMA[statusKey];

      try {
        await this.debtorsRepository.create({
          name: nome,
          cpfCnpj,
          email: String(entry.email ?? '').trim() || undefined,
          phone: String(entry.telefone ?? '').trim() || undefined,
          ddi: String(entry.ddi ?? '').trim() || undefined,
          address: String(entry.endereco ?? '').trim() || undefined,
          city: String(entry.cidade ?? '').trim() || undefined,
          state: String(entry.estado ?? '').trim() || undefined,
          zipCode: String(entry.cep ?? '').trim() || undefined,
          country: String(entry.pais ?? '').trim() || undefined,
          profession: String(entry.profissao ?? '').trim() || undefined,
          product: String(entry.produto ?? '').trim() || undefined,
          tag: String(entry.etiqueta ?? '').trim() || undefined,
          seller: String(entry.vendedor ?? '').trim() || undefined,
          notes: String(entry.observacoes ?? '').trim() || undefined,
          status: (prismaStatus as any) ?? 'ACTIVE',
          totalDebt: parseNumber(entry.valor_divida),
          debtDate: parseDate(entry.data_divida) ? new Date(parseDate(entry.data_divida)!) : undefined,
          originalPurchaseAmount: parseNumber(entry.valor_compra_original),
          purchaseDate: parseDate(entry.data_compra) ? new Date(parseDate(entry.data_compra)!) : undefined,
          paymentMethod: String(entry.metodo_pagamento ?? '').trim() || undefined,
          originalInstallments: parseNumber(entry.parcelas_originais) ? Math.round(parseNumber(entry.parcelas_originais)!) : undefined,
          installmentAmount: parseNumber(entry.valor_parcela),
          defaultStartDate: parseDate(entry.data_inicio_inadimplencia) ? new Date(parseDate(entry.data_inicio_inadimplencia)!) : undefined,
          paidInstallments: parseNumber(entry.parcelas_pagas) ? Math.round(parseNumber(entry.parcelas_pagas)!) : undefined,
          accruedInterest: parseNumber(entry.juros_acumulados),
          penalties: parseNumber(entry.multas),
          createdById,
        });
        results.created++;
      } catch (err: any) {
        if (err?.code === 'P2002') {
          results.skipped++;
        } else {
          results.errors.push({ row: rowNum, reason: err?.message ?? 'Erro desconhecido' });
        }
      }
    }

    return results;
  }
}
