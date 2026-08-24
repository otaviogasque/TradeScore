-- Busca por texto (contains/ILIKE '%termo%') nunca usa índice B-tree normal —
-- sem isso, toda tecla digitada na busca de usuários/clientes força uma
-- varredura sequencial completa nas tabelas. pg_trgm + índice GIN resolve
-- isso pra busca parcial (ver UsersRepository.findAll e
-- CustomersRepository.buildWhere, que fazem esse tipo de busca em
-- name/email/department/cpfCnpj).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "customers_name_trgm_idx" ON "customers" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "customers_email_trgm_idx" ON "customers" USING GIN ("email" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "customers_cpf_cnpj_trgm_idx" ON "customers" USING GIN ("cpfCnpj" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "users_name_trgm_idx" ON "users" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "users_email_trgm_idx" ON "users" USING GIN ("email" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "users_department_trgm_idx" ON "users" USING GIN ("department" gin_trgm_ops);
