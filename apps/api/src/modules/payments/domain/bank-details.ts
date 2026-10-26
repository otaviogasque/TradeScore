/**
 * Dados bancários de uma forma de pagamento: para onde o aluno transfere.
 *
 * Só o LÍDER DA COBRANÇA altera (decisão de 26/10/2026). Trocar a conta de
 * destino é o caminho mais curto para desviar pagamento, então não fica com quem
 * apenas administra o cadastro (admin/dev): cada mudança vai para os Logs com o
 * valor anterior e o novo.
 */
export const BANK_FIELDS = ['bankName', 'bankAgency', 'bankAccount', 'pixKey'] as const;
export type BankField = (typeof BANK_FIELDS)[number];
export type BankDetails = Partial<Record<BankField, string | null>>;

export const BANK_FIELD_LABELS: Record<BankField, string> = {
  bankName: 'Banco',
  bankAgency: 'Agência',
  bankAccount: 'Conta',
  pixKey: 'Chave PIX',
};

// Mesmo critério das aprovações (NotificationsService.notifySectorLeads): líder
// ativo cujo setor contém "Cobrança".
export function isCollectionsLead(user: { isSectorLead?: boolean | null; department?: string | null; status?: string | null } | null): boolean {
  if (!user || !user.isSectorLead || user.status !== 'ACTIVE') return false;
  return (user.department ?? '').toLowerCase().includes('cobrança');
}

const norm = (v: string | null | undefined) => (v ?? '').trim();

/**
 * Campos bancários que mudam de `before` para `after`. Só considera os campos
 * presentes em `after` — ausente = não mexe (é como o PUT da tela se comporta).
 */
export function bankChanges(before: BankDetails | null, after: BankDetails): { field: BankField; from: string; to: string }[] {
  return BANK_FIELDS.filter((f) => f in after && after[f] !== undefined)
    .map((f) => ({ field: f, from: norm(before?.[f]), to: norm(after[f]) }))
    .filter((c) => c.from !== c.to);
}

/** Frase para a coluna Detalhes dos Logs. */
export function describeBankChanges(methodName: string, changes: { field: BankField; from: string; to: string }[]): string {
  const partes = changes.map((c) => `${BANK_FIELD_LABELS[c.field]}: "${c.from || 'vazio'}" → "${c.to || 'vazio'}"`);
  return `Alterou os dados bancários da forma de pagamento "${methodName.trim()}" — ${partes.join('; ')}`;
}
