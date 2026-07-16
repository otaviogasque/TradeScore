-- Cobranças manuais (formas de pagamento marcadas como "manual" no catálogo, ou
-- métodos sem gateway automático como transferência bancária/outro) agora viram
-- uma Charge de verdade (gateway=MANUAL) em vez de serem descartadas — precisa de
-- um ChargeMethod pra cada método do catálogo que antes não tinha equivalente.
ALTER TYPE "ChargeMethod" ADD VALUE 'BANK_TRANSFER';
ALTER TYPE "ChargeMethod" ADD VALUE 'OTHER';
