-- Estruturas que a devolução TradeScore → BigQuery espera encontrar.
-- Projeto `leads-ts`, dataset `Financeiro`.
--
-- Por que tabela separada e não colunas na própria `inadimplentes`: toda a
-- `inadimplentes` é recriada a cada carga do ETL (todas as linhas compartilham
-- o mesmo `_carregado_em`), então status escrito lá some na recarga seguinte.
-- As views abaixo devolvem a experiência de "uma tabela só" sem esse risco.
--
-- ── A CHAVE: `source_id` = `inadimplentes.id` ─────────────────────────────
-- Até 23/09/2026 a chave se chamava `real_id` e a view juntava por
-- `i.real_id`. Estava errado de dois jeitos:
--
--   1. O `real_id` é reatribuído pela origem entre um export e outro — só 43%
--      das parcelas mantêm o mesmo `real_id` entre duas cargas, contra 99% do
--      `id`. Uma devolução presa ao `real_id` "migraria" para outra parcela.
--
--   2. Desde 21/09 o TradeScore passou a mandar o `id` nessa coluna (é o que o
--      ledger de sincronização guarda). O join por `real_id` casava 0,0% das
--      parcelas com a certa e 20,5% com OUTRA parcela — status colado no
--      devedor errado. Nada chegou a ser gravado: a tabela estava vazia.
--
-- O nome `source_id` existe para a coluna dizer qual chave é.


-- ── 0. Migração da versão anterior ────────────────────────────────────────
-- Rodado em 23/09/2026. A tabela estava vazia (0 linhas, sem buffer de
-- streaming), então foi recriada em vez de renomeada. Deixado aqui como
-- registro; não rode de novo sobre uma tabela com dados.
--
-- CREATE OR REPLACE TABLE `leads-ts.Financeiro.tradescore_status` ( ...abaixo... )


-- ── 1. Destino das escritas ────────────────────────────────────────────────
-- Append-only: cada mudança de negociação vira uma linha nova. O histórico sai
-- de graça e não há UPDATE linha a linha (que no BigQuery é lento e tem quota).
--
-- NUMERIC e não FLOAT64 para valores: é dinheiro, e ponto flutuante binário
-- não representa centavos exatamente.
CREATE TABLE IF NOT EXISTS `leads-ts.Financeiro.tradescore_status` (
  source_id                STRING    NOT NULL,  -- = inadimplentes.id
  customer_name            STRING,
  customer_email           STRING,
  negotiation_id           STRING    NOT NULL,
  -- PENDING, IN_PROGRESS, AGREED, CANCELLED, COMPLETED — e DELETED, que não
  -- existe no TradeScore: é como uma negociação excluída (soft-delete) chega
  -- aqui, para não seguir aparecendo como ativa sobre parcelas reabertas.
  negotiation_status       STRING    NOT NULL,
  discount_approval_status STRING,              -- PENDING, APPROVED, REJECTED
  original_amount          NUMERIC,
  proposed_amount          NUMERIC,
  discount_amount          NUMERIC,
  amount_recovered         NUMERIC,
  remaining_balance        NUMERIC,
  planned_installments     INT64,
  negotiation_updated_at   TIMESTAMP NOT NULL,
  exported_at              TIMESTAMP NOT NULL
)
PARTITION BY DATE(exported_at)
CLUSTER BY source_id;


-- ── 2. Último status por parcela ───────────────────────────────────────────
-- Desempate por negotiation_updated_at (momento do evento no TradeScore) e não
-- por exported_at: um lote atrasado não pode sobrescrever um evento mais novo
-- que já chegou.
CREATE OR REPLACE VIEW `leads-ts.Financeiro.tradescore_status_atual` AS
SELECT * EXCEPT(rn)
FROM (
  SELECT
    *,
    ROW_NUMBER() OVER (
      PARTITION BY source_id
      ORDER BY negotiation_updated_at DESC, exported_at DESC
    ) AS rn
  FROM `leads-ts.Financeiro.tradescore_status`
)
WHERE rn = 1;


-- ── 3. A view que a operação consulta ──────────────────────────────────────
-- `inadimplentes` enriquecida com o que o TradeScore apurou. LEFT JOIN: parcela
-- ainda não trabalhada aparece com os campos de status nulos, não some.
CREATE OR REPLACE VIEW `leads-ts.Financeiro.inadimplentes_com_status` AS
SELECT
  i.*,
  s.negotiation_id,
  s.negotiation_status,
  s.discount_approval_status,
  s.original_amount,
  s.proposed_amount,
  s.discount_amount,
  s.amount_recovered,
  s.remaining_balance,
  s.planned_installments,
  s.negotiation_updated_at
FROM `leads-ts.Financeiro.inadimplentes` i
LEFT JOIN `leads-ts.Financeiro.tradescore_status_atual` s
  ON s.source_id = i.id;
