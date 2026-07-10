import { InadimplenteSourceRow } from './inadimplente-source-row';

/**
 * Decide quais linhas de origem pertencem ao mesmo FinancialTitle.
 *
 * real_id NÃO serve para isso: é o identificador técnico de cada registro
 * (parcela) na origem (MySQL), usado como chave de idempotência/
 * rastreabilidade da sincronização — cada parcela tem um real_id próprio.
 *
 * A estratégia de agrupamento é isolada nesta interface para que, se a
 * origem passar a fornecer um identificador de contrato/título confiável,
 * baste trocar a implementação sem tocar no restante do módulo.
 */
export interface FinancialTitleGroupingStrategy {
  groupKeyFor(row: InadimplenteSourceRow): string;
}

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function normalizeNumeric(value: string | null | undefined): string {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? String(parsed) : normalize(value);
}

/** Mesma prioridade usada no dedupe de Customer: email > telefone > nome. */
export function customerIdentityKeyFor(row: InadimplenteSourceRow): string {
  if (row.email && row.email.trim()) return `email:${normalize(row.email)}`;
  if (row.phone && row.phone.trim()) return `phone:${row.phone.replace(/\D/g, '')}`;
  return `name:${normalize(row.customerName)}`;
}

/**
 * Estratégia v1 (decisão explícita de negócio, não heurística técnica):
 * agrupa por cliente + description + costCenter + unit + totalInstallments.
 * Premissa: contratos deste tipo têm alto valor e não se espera que um mesmo
 * cliente tenha dois contratos idênticos simultaneamente. Se isso deixar de
 * valer, ou a origem passar a fornecer um identificador de contrato, troque
 * esta estratégia.
 */
export class CompositeAttributesGroupingStrategy implements FinancialTitleGroupingStrategy {
  groupKeyFor(row: InadimplenteSourceRow): string {
    return [
      customerIdentityKeyFor(row),
      normalize(row.description),
      normalize(row.costCenter),
      normalize(row.unit),
      normalizeNumeric(row.totalInstallments),
    ].join('|');
  }
}
