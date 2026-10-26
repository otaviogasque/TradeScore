-- Comprovante de parcela original já paga por fora: o recibo passa a poder
-- apontar para uma parcela (installmentId) em vez de uma negociação. Validar esse
-- comprovante dá baixa na parcela (ver UpdateReceiptStatusUseCase).

-- AlterTable
ALTER TABLE "receipts" ADD COLUMN     "installmentId" TEXT,
ALTER COLUMN "negotiationId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "receipts_installmentId_idx" ON "receipts"("installmentId");

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_installmentId_fkey" FOREIGN KEY ("installmentId") REFERENCES "installments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Exatamente um alvo: negociação OU parcela. Todos os registros existentes têm
-- negotiationId (era obrigatório) e installmentId nulo, então passam.
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_target_check" CHECK (("negotiationId" IS NOT NULL) <> ("installmentId" IS NOT NULL));
