import { readFileSync } from 'node:fs';
import { InadimplenteSourceRow } from '../domain/inadimplente-source-row';

/**
 * Lê um export CSV de `leads-ts.Financeiro.inadimplentes` e devolve as linhas
 * no MESMO formato normalizado que o BigQueryInadimplentesAdapter — de modo
 * que mapper, strategy, ledger e use case não saibam a diferença.
 *
 * Existe para a carga a partir de um CSV exportado à mão, quando a API não tem
 * credencial de BigQuery no ambiente. Não substitui o adapter oficial: assim
 * que BIGQUERY_SERVICE_ACCOUNT existir, a origem volta a ser o BigQuery.
 */

// ─── Reparo de encoding ──────────────────────────────────────────────────────
// O export chega com mojibake: bytes Latin-1/CP1252 da origem foram decodificados
// como CP850 e regravados em UTF-8 ("cartão" → "cartÒo", "crédito" → "crÚdito").
// O reparo desfaz exatamente esse caminho: caractere → byte CP850 → caractere
// CP1252. Só a faixa alta (0x80-0xFF) é afetada; ASCII passa intacto.
const CP850_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒ' +
  'áíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐' +
  '└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀' +
  'ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ';

// 0x80-0x9F do CP1252 tem 5 posições INDEFINIDAS (0x81, 0x8D, 0x8F, 0x90, 0x9D).
// Escrever esta faixa como string corrida omite os buracos e desloca toda a
// tabela — daí o array explícito com `undefined`. De 0xA0 pra cima o CP1252 é
// idêntico ao Latin-1, então o próprio Buffer resolve.
const CP1252_80_9F: (string | undefined)[] = [
  '€', undefined, '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', undefined, 'Ž', undefined,
  undefined, '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', undefined, 'ž', 'Ÿ',
];

// Tabela errada por um caractere corrompe silenciosamente todo nome acentuado
// da base — falhar no load é muito melhor do que gravar 9.710 títulos com lixo.
if (CP850_HIGH.length !== 128) {
  throw new Error(`Tabela CP850 corrompida: ${CP850_HIGH.length} caracteres, esperado 128.`);
}
if (CP1252_80_9F.length !== 32) {
  throw new Error(`Tabela CP1252 corrompida: ${CP1252_80_9F.length} posições, esperado 32.`);
}

function cp1252(byte: number): string | undefined {
  if (byte >= 0xa0) return Buffer.from([byte]).toString('latin1');
  return CP1252_80_9F[byte - 0x80];
}

const CP850_TO_BYTE = new Map<string, number>();
for (let i = 0; i < CP850_HIGH.length; i++) {
  if (!CP850_TO_BYTE.has(CP850_HIGH[i])) CP850_TO_BYTE.set(CP850_HIGH[i], 0x80 + i);
}

// Letras acentuadas que de fato aparecem em nome/descrição em português.
// Servem para medir se o texto "parece português" antes e depois do reparo.
const PORTUGUES_PLAUSIVEL = new Set([
  ...'áàâãäéêëíìîóôõöúùûüçñºª',
  ...'ÁÀÂÃÄÉÊËÍÌÎÓÔÕÖÚÙÛÜÇÑ',
]);

// Pontua só a faixa alta. O contexto importa: contar apenas "é letra portuguesa
// válida" empata em casos como "JosÚ" contra "José", porque Ú também é letra
// nossa — e no empate o texto corrompido era preservado. O que separa os dois é
// a POSIÇÃO: maiúscula acentuada no meio de palavra minúscula não acontece em
// nome próprio, enquanto "Ângela" e "Órgão" começam palavra.
function plausibilidadeAcentuada(text: string): number {
  let score = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const cp = ch.codePointAt(0) as number;
    if (cp < 0x80) continue;

    if (!PORTUGUES_PLAUSIVEL.has(ch)) {
      score -= 2;
      continue;
    }

    const isMaiuscula = ch === ch.toUpperCase() && ch !== ch.toLowerCase();
    const anterior = text[i - 1] ?? ' ';
    const depoisDeMinuscula = /\p{Ll}/u.test(anterior);

    // Maiúscula acentuada colada em minúscula é a assinatura do mojibake.
    score += isMaiuscula && depoisDeMinuscula ? -1 : 2;
  }
  return score;
}

/**
 * Aplica o reparo SÓ se ele melhorar o texto.
 *
 * O reparo acima assume uma corrupção específica (CP1252 lido como CP850). Num
 * CSV que já chega em UTF-8 correto — o que acontece quando o export vem do
 * `bq query` em vez do Excel — ele faz o caminho INVERSO e corrompe: 'ã' virava
 * 'Æ' e 'é' virava '‚', em 89 mil linhas de nome de cliente. Como as duas
 * origens existem, a decisão não pode ser fixa: mede-se a plausibilidade das
 * duas versões e fica a melhor. Texto sem acento pontua 0 nas duas, e aí o
 * original é preservado.
 */
export function repairMojibakeIfNeeded(text: string): string {
  const repaired = repairMojibake(text);
  return plausibilidadeAcentuada(repaired) > plausibilidadeAcentuada(text) ? repaired : text;
}

export function repairMojibake(text: string): string {
  let out = '';
  for (const ch of text) {
    if (ch.codePointAt(0) < 0x80) {
      out += ch;
      continue;
    }
    const byte = CP850_TO_BYTE.get(ch);
    // Caractere fora da tabela CP850 já está correto (ou é indecifrável):
    // preservar é mais seguro do que adivinhar.
    out += byte === undefined ? ch : (cp1252(byte) ?? ch);
  }
  return out;
}

// ─── Parser CSV ──────────────────────────────────────────────────────────────
// RFC 4180 mínimo: campos entre aspas podem conter vírgula, quebra de linha e
// aspas escapadas (""). O export tem 65 linhas nesse formato, então um split(',')
// ingênuo corromperia justamente os registros com vírgula no nome/descrição.
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// ─── Conversões ──────────────────────────────────────────────────────────────
const text = (value: string | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
};

const num = (value: string | undefined): number | null => {
  const raw = text(value);
  if (raw == null) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
};

/** Colunas esperadas — mesmas 18 que o adapter do BigQuery projeta na query. */
const REQUIRED_COLUMNS = [
  'id', 'real_id', 'data_vencimento', 'dias_atraso', 'cliente', 'descricao',
  'forma_recebimento', 'centro_custo', 'unidade', 'parcela', 'parcelas_total',
  'valor', 'valor_cents', 'eh_distrato', 'profile', 'email', 'telefone',
  '_carregado_em',
];

export class CsvInadimplentesAdapter {
  constructor(private readonly filePath: string) {}

  async fetchAll(): Promise<InadimplenteSourceRow[]> {
    // ﻿: o BOM do export não é mojibake e não está na tabela CP850 —
    // some aqui, antes do parser, para não virar parte do nome da 1ª coluna.
    const raw = repairMojibakeIfNeeded(readFileSync(this.filePath, 'utf8').replace(/^﻿/, ''));
    const rows = parseCsv(raw);
    if (rows.length === 0) throw new Error(`CSV vazio: ${this.filePath}`);

    const header = rows[0].map((h) => h.trim());
    const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
    if (missing.length > 0) {
      throw new Error(
        `CSV sem as colunas esperadas: ${missing.join(', ')}. ` +
          `Cabeçalho encontrado: ${header.join(', ')}`,
      );
    }

    // Índice por nome, não por posição: reordenar colunas no export não quebra.
    const at = (row: string[], column: string) => row[header.indexOf(column)];

    return rows
      .slice(1)
      .filter((row) => row.some((field) => field.trim().length > 0))
      .map((row) => ({
        id: text(at(row, 'id')) ?? '',
        realId: text(at(row, 'real_id')),
        dueDate: text(at(row, 'data_vencimento')),
        daysOverdue: num(at(row, 'dias_atraso')),
        customerName: text(at(row, 'cliente')),
        description: text(at(row, 'descricao')),
        paymentMethod: text(at(row, 'forma_recebimento')),
        costCenter: text(at(row, 'centro_custo')),
        unit: text(at(row, 'unidade')),
        installmentNumber: text(at(row, 'parcela')),
        totalInstallments: text(at(row, 'parcelas_total')),
        amount: num(at(row, 'valor')),
        amountCents: num(at(row, 'valor_cents')),
        isWrittenOff: num(at(row, 'eh_distrato')),
        profile: text(at(row, 'profile')),
        email: text(at(row, 'email')),
        phone: text(at(row, 'telefone')),
        loadedAt: text(at(row, '_carregado_em')),
      }));
  }
}
