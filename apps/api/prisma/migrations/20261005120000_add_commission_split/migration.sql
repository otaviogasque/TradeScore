-- Comissão por tempo de atraso + split da dupla (ver commission-policy.ts).
--
-- Colunas opcionais e idempotentes (IF NOT EXISTS), no mesmo esquema das
-- anteriores: aplicar ANTES do deploy que passa a usá-las. Na ordem inversa, a
-- tela de Comissões e o lançamento da comissão no acordo falham até a migração
-- rodar.
ALTER TABLE "commissions" ADD COLUMN IF NOT EXISTS "daysOverdue" INTEGER;
ALTER TABLE "commissions" ADD COLUMN IF NOT EXISTS "partnerId" TEXT;
ALTER TABLE "commissions" ADD COLUMN IF NOT EXISTS "negotiatorShare" DECIMAL(5,2);

DO $$ BEGIN
  ALTER TABLE "commissions" ADD CONSTRAINT "commissions_partnerId_fkey"
    FOREIGN KEY ("partnerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "commissions_partnerId_idx" ON "commissions"("partnerId");
