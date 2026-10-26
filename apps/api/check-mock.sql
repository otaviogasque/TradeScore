-- Inventário de dados de mockup x dados reais — SOMENTE LEITURA.
-- Cole no SQL Editor do Supabase do ambiente a limpar e rode. Não altera nada.
--
-- Critério de "real": todo título vindo do BigQuery deixa rastro em
-- sync_source_records ("financialTitleId"/"installmentId"). Título sem esse
-- rastro foi criado à mão — é mock. Cliente é real se tem pelo menos um
-- título real; senão é mock, e tudo pendurado nele (negociação, pagamento,
-- cobrança, comprovante, comissão) também é.
--
-- Nomes: tabelas snake_case (@@map), colunas camelCase entre aspas duplas..

with titulos as (
  select
    t.id,
    t."customerId",
    exists (
      select 1 from sync_source_records s where s."financialTitleId" = t.id
    ) as real
  from financial_titles t
),
clientes as (
  select
    c.id,
    c.name,
    c."createdAt",
    coalesce(bool_or(t.real), false) as real
  from customers c
  left join titulos t on t."customerId" = c.id
  group by c.id, c.name, c."createdAt"
),
mock_cli as (select id from clientes where not real),
mock_neg as (
  select n.id from negotiations n where n."customerId" in (select id from mock_cli)
),
sync as (
  select coalesce(
    to_char(max(r."startedAt"), 'YYYY-MM-DD HH24:MI') || ' — status ' || max(r.status::text)
      || ', ' || coalesce(max(r."createdCount"), 0) || ' criados',
    'NENHUMA execucao de sync registrada'
  ) v
  from sync_runs r
  where r.id = (select id from sync_runs order by "startedAt" desc limit 1)
)
select '1. Titulos financeiros' as item,
       count(*) filter (where real) || ' reais (sync) / '
    || count(*) filter (where not real) || ' mock' as resultado
from titulos
union all
select '2. Clientes',
       count(*) filter (where real) || ' reais / '
    || count(*) filter (where not real) || ' mock'
from clientes
union all
select '3. Clientes mock mais recentes',
       coalesce(string_agg(name || ' (' || to_char("createdAt", 'DD/MM') || ')', ' | '), '-')
from (select name, "createdAt" from clientes where not real order by "createdAt" desc limit 8) x
union all
select '4. Parcelas de titulos mock',
       count(*)::text
from installments i where i."financialTitleId" in (select id from titulos where not real)
union all
select '5. Negociacoes em clientes mock',
       count(*)::text from mock_neg
union all
select '6. Pagamentos em clientes mock',
       count(*)::text from payments p where p."customerId" in (select id from mock_cli)
union all
select '7. Cobrancas ligadas a esses pagamentos',
       count(*)::text from charges ch
       where ch."paymentId" in (select id from payments where "customerId" in (select id from mock_cli))
union all
select '8. Comprovantes / links / comissoes em negociacoes mock',
       (select count(*) from receipts where "negotiationId" in (select id from mock_neg)) || ' comprovantes, '
    || (select count(*) from payment_links where "negotiationId" in (select id from mock_neg)) || ' links, '
    || (select count(*) from commissions where "negotiationId" in (select id from mock_neg)) || ' comissoes'
union all
select '9. Ultima sincronizacao financeira', v from sync
union all
-- Caso limite: titulo criado a mao num cliente que TEM titulo real. O
-- remove-mock.sql nao toca nesses (apagar mexeria em negociacao real).
-- Se vier > 0, decidir manualmente titulo a titulo.
select '10. Titulos mock em cliente REAL (revisar a mao)',
       count(*)::text
from titulos t
where not t.real
  and t."customerId" in (select id from clientes where real);
