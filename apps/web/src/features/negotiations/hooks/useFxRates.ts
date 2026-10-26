'use client';

import { useEffect, useState } from 'react';
import { FxRates } from '../utils/payment-simulation';

/**
 * Cotação ao vivo, base BRL: rates[cur] = quantas unidades de `cur` valem 1 BRL
 * (BRL=1). null = ainda não carregou / indisponível. Usado só pra EXIBIR e pro
 * valor enviado à cobrança PayPal — o valor gravado da negociação continua SEMPRE
 * em R$ (ver createFx).
 *
 * API pública gratuita, sem chave. Falha silenciosa: sem cotação, a troca de
 * moeda estrangeira é bloqueada (ver o seletor em PaymentSimulationsTable) e tudo
 * segue em R$.
 */
export function useFxRates(): FxRates {
  const [fxRates, setFxRates] = useState<FxRates>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('https://open.er-api.com/v6/latest/BRL')
      .then((r) => r.json())
      .then((d) => {
        if (cancelled || d?.result !== 'success' || !d.rates) return;
        setFxRates({ BRL: 1, USD: d.rates.USD, EUR: d.rates.EUR, GBP: d.rates.GBP, AOA: d.rates.AOA });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return fxRates;
}
