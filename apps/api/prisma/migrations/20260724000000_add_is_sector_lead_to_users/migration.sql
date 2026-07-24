-- Marca o líder do setor (usado para rotear pedidos de aprovação ao líder).
ALTER TABLE "users" ADD COLUMN "isSectorLead" BOOLEAN NOT NULL DEFAULT false;
