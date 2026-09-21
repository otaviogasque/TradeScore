-- Indices nas colunas de chave estrangeira de sync_source_records.
--
-- O Prisma nao cria indice para coluna de FK automaticamente. Sem eles, o
-- Postgres valida a FK ao excluir uma parcela varrendo sync_source_records por
-- inteiro: com 87 mil linhas, apagar 500 parcelas exigia ~44 milhoes de
-- leituras e o statement_timeout de 120s abortava a transacao inteira.
--
-- IF NOT EXISTS porque os indices foram criados manualmente em 21/09/2026, com
-- CONCURRENTLY, para destravar uma limpeza em andamento — esta migration
-- registra no historico o que ja existe no banco, e permanece aplicavel em
-- ambientes onde ainda nao existam.

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sync_source_records_installmentId_idx" ON "sync_source_records"("installmentId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sync_source_records_financialTitleId_idx" ON "sync_source_records"("financialTitleId");
