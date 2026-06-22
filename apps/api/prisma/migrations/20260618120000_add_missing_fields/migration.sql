-- AlterTable: adiciona updatedAt em payment_links
ALTER TABLE "payment_links" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable: adiciona updatedAt e uploadedById em receipts
ALTER TABLE "receipts"
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "uploadedById" TEXT;

-- CreateTable: commission_rates
CREATE TABLE "commission_rates" (
    "id"        TEXT NOT NULL,
    "userId"    TEXT NOT NULL,
    "rate"      DECIMAL(5,2) NOT NULL DEFAULT 5,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: commission_rates.userId unique
CREATE UNIQUE INDEX "commission_rates_userId_key" ON "commission_rates"("userId");

-- AddForeignKey: commission_rates -> users
ALTER TABLE "commission_rates" ADD CONSTRAINT "commission_rates_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: receipts -> users (uploadedById)
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_uploadedById_fkey"
  FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex: receipts.uploadedById
CREATE INDEX "receipts_uploadedById_idx" ON "receipts"("uploadedById");
