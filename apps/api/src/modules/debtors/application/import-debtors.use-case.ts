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
  key.toLowerCase().trim().replace(/\s+/g, '_').normalize('NFD').replace(/[̀-ͯ]/g, '');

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
    const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    const results = { created: 0, skipped: 0, errors: [] as { row: number; reason: string }[] };

    for (let i = 0; i < raw.length; i++) {
      const rowNum = i + 2;
      const entry: ImportRow = {};
      for (const [k, v] of Object.entries(raw[i])) {
        (entry as any)[normalize(k)] = v;
      }

      const nome = String(entry.nome ?? '').trim();
      const cpfCnpj = String(entry.cpf_cnpj ?? '').trim().replace(/[.\-\/]/g, '');

      if (!nome) {
        results.errors.push({ row: rowNum, reason: 'Nome obrigatório' });
        continue;
      }
      if (!cpfCnpj) {
        results.errors.push({ row: rowNum, reason: 'CPF/CNPJ obrigatório' });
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
          debtAmount: parseNumber(entry.valor_divida),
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
