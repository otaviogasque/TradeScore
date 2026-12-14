/**
 * Renegociação PayPal: toda cobrança ativa da negociação é do gateway PayPal.
 * É o caminho do aluno internacional, que não tem CPF — e sem CPF não há termo
 * de renegociação a assinar (pedido da Cobrança, 28/11/2026).
 *
 * No backend o termo só segura boleto futuro (ver renegotiation-flow.ts na API),
 * e cobrança PayPal nunca é guardada — então para PayPal o termo nunca bloqueou
 * nada; esta regra só tira da tela uma etapa que não se aplica.
 *
 * Com boleto (ou outra forma) junto, não é renegociação PayPal: o boleto futuro
 * continua dependendo do termo.
 */
const STATUS_INATIVOS = ['CANCELLED', 'FAILED', 'EXPIRED'];

export function isPaypalRenegotiation(charges: Array<{ gateway: string; status: string }>): boolean {
    const ativas = charges.filter((c) => !STATUS_INATIVOS.includes(c.status));
    return ativas.length > 0 && ativas.every((c) => c.gateway === 'PAYPAL');
}
