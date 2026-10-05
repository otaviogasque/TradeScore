import { CollectionPlatform } from '../types/customer.types';

/**
 * Plataforma que cobra a dívida, pela forma de recebimento do título — cópia da
 * regra da API (apps/api/src/modules/financial-titles/domain/collection-platform.ts),
 * que é quem decide: o servidor recusa negociar parcela de plataforma. Aqui só
 * serve para a tela não oferecer o que vai ser recusado. As duas andam juntas.
 */
const PLATAFORMAS: Array<[RegExp, CollectionPlatform]> = [
    [/\bprovi\b/i, 'Provi'],
    [/\btmb\b/i, 'TMB'],
    [/\bhotmart\b/i, 'Hotmart'],
];

export function platformOfPaymentMethod(paymentMethod: string | null | undefined): CollectionPlatform | null {
    if (!paymentMethod) return null;
    for (const [regex, plataforma] of PLATAFORMAS) {
        if (regex.test(paymentMethod)) return plataforma;
    }
    return null;
}
