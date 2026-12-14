/**
 * O termo de renegociação só existe para renegociação via boleto (pedido da
 * Cobrança, 07/12/2026): é ele que libera os boletos futuros. Pagamento de uma
 * parcela no cartão, PIX ou transferência não tem termo a assinar.
 *
 * É a mesma regra do backend: lá o termo só segura boleto que não é entrada
 * (isDeferrableBoleto em apps/api/src/modules/negotiations/domain/renegotiation-flow.ts).
 * Sem boleto futuro, o termo nunca bloqueou nada; a etapa só aparecia na tela.
 *
 * Plano SKIPPED não emitiu nem vai emitir nada, então não conta. Plano FAILED
 * conta: é um boleto que ainda vai ser tentado de novo.
 */
export function hasFutureBoleto(
    plans: Array<{ method: string; isDownPayment?: boolean; status?: string }>,
): boolean {
    return plans.some((p) => p.method === 'BOLETO' && !p.isDownPayment && p.status !== 'SKIPPED');
}
