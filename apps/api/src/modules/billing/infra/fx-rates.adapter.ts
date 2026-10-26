import { Injectable, Logger } from '@nestjs/common';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

/** rates[moeda] = quantas unidades da moeda valem 1 BRL. */
export type FxRates = Partial<Record<string, number>>;

const URL_COTACAO = 'https://open.er-api.com/v6/latest/BRL';
const CACHE_TTL_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 3000;

/**
 * Cotação do dia, base BRL — a MESMA fonte que a tela usa (useFxRates no front),
 * para o servidor poder conferir um valor que chegou já convertido.
 *
 * Existe por causa da cobrança PayPal em moeda estrangeira: o item chega com o
 * valor em USD/EUR/GBP, e sem cotação o backend não tinha como somá-lo ao resto e
 * comparar com o valor da negociação. Até 02/10/2026 a conferência simplesmente
 * pulava esses itens (VULN-006).
 *
 * Devolve null quando não consegue — e quem chama RECUSA, não libera.
 */
@Injectable()
export class FxRatesAdapter {
  private readonly logger = new Logger(FxRatesAdapter.name);

  constructor(private readonly cache: TtlCacheService) {}

  async getRates(): Promise<FxRates | null> {
    try {
      return await this.cache.getOrSet('fx-rates:BRL', CACHE_TTL_MS, () => this.fetchRates());
    } catch (err) {
      this.logger.warn(`Cotação indisponível: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }

  private async fetchRates(): Promise<FxRates> {
    const res = await fetch(URL_COTACAO, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body: any = await res.json();
    if (!res.ok || body?.result !== 'success' || !body.rates) {
      // Lançar (e não devolver null) impede o cache de guardar a falha por 1h.
      throw new Error(`resposta inválida da API de cotação (status ${res.status})`);
    }
    // AOA: Bic Angola (forma manual cobrada em kwanza).
    return { BRL: 1, USD: body.rates.USD, EUR: body.rates.EUR, GBP: body.rates.GBP, AOA: body.rates.AOA };
  }
}
