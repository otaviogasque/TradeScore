-- Blacklist de cliente: para de cobrar quem a operação decidiu não cobrar mais
-- (falecimento, ação judicial, representação por advogado, pedido de não-contato).
--
-- Três colunas em vez de uma tabela: um cliente está ou não está na blacklist, e
-- quem/quando/por quê ficam no próprio registro. O histórico de entrada e saída é
-- responsabilidade do log de atividade, não deste modelo.
--
-- Não reaproveita `customers.tag` (texto livre e único, que a tela de filtros já
-- oferece como "Blacklist" sem nada nunca escrever lá): marcar a blacklist
-- apagaria a etiqueta existente e não haveria onde guardar o motivo. O filtro
-- passa a ler estas colunas.

ALTER TABLE "customers"
    ADD COLUMN "blacklistedAt"   TIMESTAMP(3),
    ADD COLUMN "blacklistReason" TEXT,
    ADD COLUMN "blacklistedById" TEXT;

ALTER TABLE "customers"
    ADD CONSTRAINT "customers_blacklistedById_fkey"
    FOREIGN KEY ("blacklistedById") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- Índice parcial: as consultas são sempre "quem está na blacklist" (ou o inverso).
-- Indexar só as linhas marcadas mantém o índice do tamanho da exceção, não da base.
CREATE INDEX "customers_blacklistedAt_idx"
    ON "customers"("blacklistedAt")
    WHERE "blacklistedAt" IS NOT NULL;

-- Backfill dos clientes que alguém marcou à mão pelo campo de etiqueta livre,
-- enquanto a feature não existia. Sem motivo e sem responsável — é o que se sabe.
UPDATE "customers"
SET "blacklistedAt"   = COALESCE("updatedAt", CURRENT_TIMESTAMP),
    "blacklistReason" = 'Migrado da etiqueta "Blacklist"; motivo não registrado'
WHERE TRIM(LOWER("tag")) = 'blacklist'
  AND "blacklistedAt" IS NULL;
