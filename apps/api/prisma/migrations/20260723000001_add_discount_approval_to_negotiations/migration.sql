-- CreateEnum
CREATE TYPE "DiscountApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "negotiations" ADD COLUMN     "discountApprovalStatus" "DiscountApprovalStatus",
ADD COLUMN     "discountApprovedById" TEXT,
ADD COLUMN     "discountApprovedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "negotiations_discountApprovalStatus_idx" ON "negotiations"("discountApprovalStatus");

-- AddForeignKey
ALTER TABLE "negotiations" ADD CONSTRAINT "negotiations_discountApprovedById_fkey" FOREIGN KEY ("discountApprovedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
