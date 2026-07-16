-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "gatewayCustomerId" TEXT;

-- AlterTable
ALTER TABLE "charges" ADD COLUMN     "idempotencyKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "customers_gatewayCustomerId_key" ON "customers"("gatewayCustomerId");

-- CreateIndex
CREATE INDEX "charges_idempotencyKey_idx" ON "charges"("idempotencyKey");
