-- Verificação de estado do ambiente de DEV — SOMENTE LEITURA.
-- Cole no SQL Editor do Supabase do projeto de dev e rode.
-- Uma única query: devolve 7 linhas rotuladas.
--
-- Nomes: tabelas são snake_case (@@map no Prisma), colunas são camelCase e por
-- isso precisam de aspas duplas ("commissionRate", "customerId", "isActive").

with fernando as (
  select coalesce(
    string_agg(name || ' <' || email || '> ' || role::text || ' / ' || coalesce(department, '-'), ' | '),
    'NENHUM usuario Fernando'
  ) v
  from users
  where name ilike '%fernando%' and "deletedAt" is null
),
faixas as (
  select coalesce(
    (select left(value, 200) from settings where key = 'late_payment_interest_tiers'),
    'NAO CONFIGURADA'
  ) v
),
juros_unico as (
  select coalesce(
    (select value || '% ao mes' from settings where key = 'late_payment_interest_rate_monthly'),
    'nao configurado'
  ) v
),
regras as (
  select coalesce(
    string_agg('"' || "paymentMethod" || '" = ' || percentage || '%', ' | ' order by "paymentMethod"),
    'NENHUMA regra cadastrada'
  ) v
  from commission_rules
),
taxa_individual as (
  select count(*) || ' usuario(s)' v
  from users
  where "commissionRate" is not null and "deletedAt" is null
),
campanhas as (
  select count(*) || ' total, ' || count(*) filter (where "isActive") || ' ativa(s)' v
  from campaigns
),
produto as (
  select
    count(*) || ' titulos; '
    || count(*) filter (where t.description is not null and trim(t.description) <> '') || ' com produto preenchido; '
    || count(*) filter (
         where lower(trim(coalesce(t.description, ''))) = lower(trim(c.name))
       ) || ' onde produto = nome do cliente' v
  from financial_titles t
  join customers c on c.id = t."customerId"
)
select '1. Fernando (subir comprovantes)' as verificacao, v as resultado from fernando
union all select '2. Faixas de juros por atraso',            v from faixas
union all select '2b. Juros mensal unico (legado)',          v from juros_unico
union all select '3. Regras de comissao p/ forma de pagto',  v from regras
union all select '4. Taxa de comissao individual',           v from taxa_individual
union all select '5. Campanhas cadastradas',                 v from campanhas
union all select '6. Campo Produto nos titulos',             v from produto;
