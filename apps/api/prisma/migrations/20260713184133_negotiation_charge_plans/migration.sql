-- CreateEnum
CREATE TYPE "NegotiationChargePlanStatus" AS ENUM ('PENDING', 'GENERATED', 'SKIPPED', 'FAILED');

-- AlterTable
ALTER TABLE "charges" ADD COLUMN     "negotiationChargePlanId" TEXT;

-- CreateTable
CREATE TABLE "negotiation_charge_plans" (
    "id" TEXT NOT NULL,
    "negotiationId" TEXT NOT NULL,
    "method" "ChargeMethod" NOT NULL,
    "totalValue" DECIMAL(12,2) NOT NULL,
    "installments" INTEGER NOT NULL DEFAULT 1,
    "firstDueDate" TIMESTAMP(3) NOT NULL,
    "status" "NegotiationChargePlanStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "negotiation_charge_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "negotiation_charge_plans_negotiationId_idx" ON "negotiation_charge_plans"("negotiationId");

-- CreateIndex
CREATE INDEX "charges_negotiationChargePlanId_idx" ON "charges"("negotiationChargePlanId");

-- AddForeignKey
ALTER TABLE "charges" ADD CONSTRAINT "charges_negotiationChargePlanId_fkey" FOREIGN KEY ("negotiationChargePlanId") REFERENCES "negotiation_charge_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "negotiation_charge_plans" ADD CONSTRAINT "negotiation_charge_plans_negotiationId_fkey" FOREIGN KEY ("negotiationId") REFERENCES "negotiations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
