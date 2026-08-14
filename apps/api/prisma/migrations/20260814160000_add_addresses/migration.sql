-- Endereços de cliente: de 1 campo solto para N registros.
--
-- Os 5 campos de endereço em `customers` NÃO são removidos: passam a ser espelho
-- do endereço principal (read-model), mantendo funcionando o filtro por
-- Cidade/Estado, o export e a listagem, que leem de lá.

CREATE TABLE "addresses" (
    "id"         TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "label"      TEXT,
    "street"     TEXT,
    "number"     TEXT,
    "complement" TEXT,
    "district"   TEXT,
    "city"       TEXT,
    "state"      TEXT,
    "zipCode"    TEXT,
    "country"    TEXT,
    "isPrimary"  BOOLEAN NOT NULL DEFAULT false,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"  TIMESTAMP(3) NOT NULL,
    "deletedAt"  TIMESTAMP(3),

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "addresses_customerId_idx" ON "addresses"("customerId");

ALTER TABLE "addresses"
    ADD CONSTRAINT "addresses_customerId_fkey"
    FOREIGN KEY ("customerId") REFERENCES "customers"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Exatamente UM endereço principal por cliente. Índice único PARCIAL — o Prisma não
-- expressa "unique WHERE" no schema, então vive só aqui. Ignora os soft-deleted,
-- senão apagar e recriar o principal violaria a constraint.
CREATE UNIQUE INDEX "addresses_one_primary_per_customer"
    ON "addresses"("customerId")
    WHERE "isPrimary" = true AND "deletedAt" IS NULL;

-- Backfill: cada cliente com QUALQUER dado de endereço ganha um registro principal.
-- `street` recebe o valor inteiro de customers.address, que hoje pode vir com número
-- e complemento concatenados ("Rua X, 123, Apto 4") — quebrar isso automaticamente
-- daria palpite errado em endereço de cobrança, então fica como está e o operador
-- separa ao editar.
INSERT INTO "addresses" ("id", "customerId", "label", "street", "city", "state", "zipCode", "country", "isPrimary", "createdAt", "updatedAt")
SELECT
    gen_random_uuid()::text,
    c."id",
    'Principal',
    NULLIF(TRIM(c."address"), ''),
    NULLIF(TRIM(c."city"), ''),
    NULLIF(TRIM(c."state"), ''),
    NULLIF(TRIM(c."zipCode"), ''),
    NULLIF(TRIM(c."country"), ''),
    true,
    COALESCE(c."createdAt", CURRENT_TIMESTAMP),
    CURRENT_TIMESTAMP
FROM "customers" c
WHERE c."deletedAt" IS NULL
  AND COALESCE(NULLIF(TRIM(c."address"), ''), NULLIF(TRIM(c."city"), ''), NULLIF(TRIM(c."state"), ''), NULLIF(TRIM(c."zipCode"), ''), NULLIF(TRIM(c."country"), '')) IS NOT NULL;
