-- AlterTable payment_links
ALTER TABLE "payment_links" ADD COLUMN "deletedAt" TIMESTAMP(3);

-- AlterTable receipts
ALTER TABLE "receipts" ADD COLUMN "deletedAt" TIMESTAMP(3);

-- AlterTable notifications
ALTER TABLE "notifications" ADD COLUMN "deletedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "payment_links_deletedAt_idx" ON "payment_links"("deletedAt");

-- CreateIndex
CREATE INDEX "receipts_deletedAt_idx" ON "receipts"("deletedAt");

-- CreateIndex
CREATE INDEX "notifications_deletedAt_idx" ON "notifications"("deletedAt");
