-- Índice único PARCIAL: no máximo uma Charge "ativa" (fora de
-- CANCELLED/EXPIRED/FAILED) por idempotencyKey. Fecha a corrida em que duas
-- requisições concorrentes (duplo clique, retry de rede) passavam pela
-- checagem de aplicação (findActiveByIdempotencyKey/findAllActiveByBatchKey)
-- antes de qualquer uma commitar, criando cobrança duplicada no gateway.
--
-- Parcial (não um @unique comum) de propósito: o mesmo idempotencyKey PODE se
-- repetir ao longo do tempo entre Charges já finalizadas como
-- CANCELLED/EXPIRED/FAILED — isso é o retry legítimo já suportado pela
-- aplicação (ver IDEMPOTENCY_ALLOWS_NEW_CHARGE_STATUSES em charges.repository.ts).
-- Prisma Schema não modela índice único parcial, por isso esta migração é SQL
-- puro, sem @unique correspondente em schema.prisma.
CREATE UNIQUE INDEX "charges_active_idempotency_key_key"
  ON "charges" ("idempotencyKey")
  WHERE "idempotencyKey" IS NOT NULL
    AND "status" NOT IN ('CANCELLED', 'EXPIRED', 'FAILED');
