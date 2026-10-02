-- Navegador e sessão em cada registro de auditoria (VULN-005).
--
-- Colunas opcionais: o código atual não as lê nem as escreve, então esta
-- migração pode (e deve) ser aplicada ANTES do deploy que passa a usá-las. Na
-- ordem inversa, a gravação de auditoria falharia até a migração rodar.
--
-- IF NOT EXISTS de propósito: os deploys não rodam `prisma migrate`, então esta
-- migração costuma ser aplicada à mão (SQL Editor do Supabase). Idempotente, ela
-- pode rodar de novo depois pelo `prisma migrate deploy` sem quebrar.
ALTER TABLE "activity_logs" ADD COLUMN IF NOT EXISTS "userAgent" TEXT;
ALTER TABLE "activity_logs" ADD COLUMN IF NOT EXISTS "sessionId" TEXT;

-- "Quais ações esta sessão fez, e de quais navegadores?" é a consulta que a
-- investigação de um token copiado precisa.
CREATE INDEX IF NOT EXISTS "activity_logs_sessionId_idx" ON "activity_logs"("sessionId");
