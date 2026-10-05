import { Badge } from '@/components/ui/Badge';
import { CollectionPlatform } from '../types/customer.types';

/**
 * Selo de dívida cobrada por plataforma (Provi, TMB, Hotmart).
 *
 * Decisão de 05/10/2026: esses alunos não são carteira da cobrança — a dívida é
 * cobrada pela plataforma. Somem da lista por padrão; quando aparecem (filtro
 * "Plataforma"), o selo diz por quê. A regra que decide a plataforma é a da API
 * (financial-titles/domain/collection-platform.ts).
 */
export function PlatformBadges({ platforms }: { platforms?: CollectionPlatform[] }) {
    if (!platforms?.length) return null;
    return (
        <>
            {platforms.map(p => (
                <Badge key={p} variant="purple" className="shrink-0" title={`Dívida cobrada pela ${p}, não pela TradeStars`}>
                    {p}
                </Badge>
            ))}
        </>
    );
}
