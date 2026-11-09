-- Observação opcional de quem envia o comprovante (abatimento, pagamento parcial,
-- combinado específico), mostrada a quem valida. Coluna nula: os comprovantes
-- existentes ficam sem observação, nada a preencher.

-- AlterTable
ALTER TABLE "receipts" ADD COLUMN "notes" TEXT;
