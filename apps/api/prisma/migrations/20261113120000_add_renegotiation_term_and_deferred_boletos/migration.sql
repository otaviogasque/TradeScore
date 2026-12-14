-- Fluxo da renegociação: negociação → pagamento da entrada → termo assinado →
-- lançamento dos boletos futuros.
--
-- - negotiations.termStatus: termo de renegociação (marcação manual + PDF).
--   As negociações existentes ficam PENDING; nenhuma delas tem boleto
--   AWAITING_RELEASE, então nada muda para elas.
-- - negotiation_charge_plans.isDownPayment: linha de entrada ("+ Entrada").
-- - AWAITING_RELEASE: boleto futuro guardado até entrada paga + termo OK.

-- CreateEnum
CREATE TYPE "RenegotiationTermStatus" AS ENUM ('PENDING', 'OK');

-- AlterEnum
ALTER TYPE "NegotiationChargePlanStatus" ADD VALUE 'AWAITING_RELEASE';

-- AlterTable
ALTER TABLE "negotiations" ADD COLUMN     "termStatus" "RenegotiationTermStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "termConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "termConfirmedById" TEXT,
ADD COLUMN     "termFileUrl" TEXT,
ADD COLUMN     "termFileName" TEXT,
ADD COLUMN     "termMimeType" TEXT;

-- AlterTable
ALTER TABLE "negotiation_charge_plans" ADD COLUMN     "isDownPayment" BOOLEAN NOT NULL DEFAULT false;

-- AddForeignKey
ALTER TABLE "negotiations" ADD CONSTRAINT "negotiations_termConfirmedById_fkey" FOREIGN KEY ("termConfirmedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
