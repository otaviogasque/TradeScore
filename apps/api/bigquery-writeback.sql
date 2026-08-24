-- Estruturas que a devolução TradeScore → BigQuery espera encontrar.
-- Rodar UMA VEZ no console do BigQuery, projeto `leads-ts`.
--
-- Por que tabela separada e não colunas na própria `inadimplentes`: toda a
-- `inadimplentes` é recriada a cada carga do ETL (todas as linhas compartilham
-- o mesmo `_carregado_em`), então status escrito lá some na recarga seguinte.
-- A view abaixo devolve a experiência de "uma tabela só" sem esse risco.

-- ── 1. Destino das escritas ────────────────────────────────────────────────
-- Append-only: cada mudança de negociação vira uma linha nova. O histórico sai
-- de graça e não há UPDATE linha a linha (que no BigQuery é lento e tem quota).
CREATE TABLE IF NOT EXISTS `leads-ts.Financeiro.tradescore_status` (
  real_id                  STRING    NOT NULL,
  customer_name            STRING,
  customer_email           STRING,
  negotiation_id           STRING    NOT NULL,
  negotiation_status       STRING    NOT NULL,
  discount_approval_status STRING,
  original_amount          FLOAT64,
  proposed_amount          FLOAT64,
  discount_amount          FLOAT64,
  amount_recovered         FLOAT64,
  remaining_balance        FLOAT64,
  planned_installments     INT64,
  negotiation_updated_at   TIMESTAMP NOT NULL,
  exported_at              TIMESTAMP NOT NULL
)
PARTITION BY DATE(exported_at)
CLUSTER BY real_id;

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
      PARTITION BY real_id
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
  ON s.real_id = i.real_id;
