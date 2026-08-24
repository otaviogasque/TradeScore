-- Remoção dos dados de mockup do guia de uso.
-- Rodar no SQL Editor do Supabase de PREVIEW/PROD, DEPOIS de conferir o
-- resultado de check-mock.sql.
--
-- COMO USAR — duas passadas:
--   1ª) rode como está. Termina em ROLLBACK: nada é gravado, mas a tabela
--       final mostra exatamente quantas linhas cada DELETE apagaria.
--   2ª) confira os números, troque a última linha por COMMIT; e rode de novo.
--
-- ESCOPO: apaga só o que está pendurado em CLIENTE MOCK — cliente sem nenhum
-- título vindo do sync (sync_source_records). Título mock em cliente real NÃO
-- é tocado aqui: check-mock.sql lista esses casos à parte (item 10) porque
-- apagá-los mexeria em negociações reais. Trate-os manualmente se aparecerem.
--
-- NÃO apaga activity_logs: o rastro de auditoria de quem criou o mock fica.

begin;

create temp table mock_cli on commit drop as
  select c.id
  from customers c
  where not exists (
    select 1
    from financial_titles t
    join sync_source_records s on s."financialTitleId" = t.id
    where t."customerId" = c.id
  );

create temp table mock_neg on commit drop as
  select n.id from negotiations n where n."customerId" in (select id from mock_cli);

create temp table mock_pay on commit drop as
  select p.id from payments p where p."customerId" in (select id from mock_cli);

create temp table mock_chg on commit drop as
  select ch.id from charges ch where ch."paymentId" in (select id from mock_pay);

create temp table apagados (etapa text, linhas bigint) on commit drop;

-- Cadeia de cobrança (filhos primeiro) ─────────────────────────────────────
with d as (delete from payment_attempts where "chargeId" in (select id from mock_chg) returning 1)
insert into apagados select 'payment_attempts', count(*) from d;

with d as (delete from payment_events where "paymentId" in (select id from mock_pay) returning 1)
insert into apagados select 'payment_events', count(*) from d;

with d as (delete from charges where id in (select id from mock_chg) returning 1)
insert into apagados select 'charges', count(*) from d;

with d as (delete from payments where id in (select id from mock_pay) returning 1)
insert into apagados select 'payments', count(*) from d;

-- Dependentes da negociação ────────────────────────────────────────────────
with d as (delete from negotiation_charge_plans where "negotiationId" in (select id from mock_neg) returning 1)
insert into apagados select 'negotiation_charge_plans', count(*) from d;

with d as (delete from payment_links where "negotiationId" in (select id from mock_neg) returning 1)
insert into apagados select 'payment_links', count(*) from d;

with d as (delete from commissions where "negotiationId" in (select id from mock_neg) returning 1)
insert into apagados select 'commissions', count(*) from d;

with d as (delete from receipts where "negotiationId" in (select id from mock_neg) returning 1)
insert into apagados select 'receipts', count(*) from d;

with d as (delete from negotiation_notes where "negotiationId" in (select id from mock_neg) returning 1)
insert into apagados select 'negotiation_notes', count(*) from d;

with d as (delete from negotiation_installments where "negotiationId" in (select id from mock_neg) returning 1)
insert into apagados select 'negotiation_installments', count(*) from d;

with d as (delete from payment_plan_installments where "negotiationId" in (select id from mock_neg) returning 1)
insert into apagados select 'payment_plan_installments', count(*) from d;

with d as (delete from negotiations where id in (select id from mock_neg) returning 1)
insert into apagados select 'negotiations', count(*) from d;

-- Títulos e parcelas do cliente mock ───────────────────────────────────────
with d as (
  delete from installments
  where "financialTitleId" in (select id from financial_titles where "customerId" in (select id from mock_cli))
  returning 1
)
insert into apagados select 'installments', count(*) from d;

with d as (delete from financial_titles where "customerId" in (select id from mock_cli) returning 1)
insert into apagados select 'financial_titles', count(*) from d;

-- Cliente mock (addresses e customer_notes têm ON DELETE CASCADE; apagados
-- explicitamente só para o relatório mostrar o volume) ─────────────────────
with d as (delete from customer_notes where "customerId" in (select id from mock_cli) returning 1)
insert into apagados select 'customer_notes', count(*) from d;

with d as (delete from addresses where "customerId" in (select id from mock_cli) returning 1)
insert into apagados select 'addresses', count(*) from d;

with d as (delete from customers where id in (select id from mock_cli) returning 1)
insert into apagados select 'customers', count(*) from d;

select etapa, linhas from apagados order by linhas desc, etapa;

-- Troque por COMMIT; na 2ª passada, depois de conferir os números acima.
rollback;
