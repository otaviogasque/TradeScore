/*
  Warnings:

  - You are about to drop the column `resource` on the `activity_logs` table. All the data in the column will be lost.
  - You are about to drop the column `resourceId` on the `activity_logs` table. All the data in the column will be lost.
  - You are about to drop the column `debtorId` on the `negotiations` table. All the data in the column will be lost.
  - You are about to drop the column `installments` on the `negotiations` table. All the data in the column will be lost.
  - You are about to drop the column `totalAmount` on the `negotiations` table. All the data in the column will be lost.
  - You are about to drop the column `url` on the `payment_links` table. All the data in the column will be lost.
  - You are about to drop the `commission_rates` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `debtors` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `module` to the `activity_logs` table without a default value. This is not possible if the table is not empty.
  - Added the required column `customerId` to the `negotiations` table without a default value. This is not possible if the table is not empty.
  - Added the required column `originalAmount` to the `negotiations` table without a default value. This is not possible if the table is not empty.
  - Added the required column `proposedAmount` to the `negotiations` table without a default value. This is not possible if the table is not empty.
  - Added the required column `link` to the `payment_links` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "FinancialTitleStatus" AS ENUM ('OPEN', 'IN_NEGOTIATION', 'PARTIALLY_PAID', 'PAID', 'WRITTEN_OFF', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InstallmentStatus" AS ENUM ('PENDING', 'PAID', 'OVERDUE', 'RENEGOTIATED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SyncRunType" AS ENUM ('INITIAL_LOAD', 'DAILY_INCREMENTAL', 'PRE_GO_LIVE_UPDATE');

-- CreateEnum
CREATE TYPE "SyncRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "SyncRecordAction" AS ENUM ('CREATED', 'SKIPPED_EXISTING', 'UPDATED', 'ERROR');

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'DEV';

-- DropForeignKey
ALTER TABLE "commission_rates" DROP CONSTRAINT "commission_rates_userId_fkey";

-- DropForeignKey
ALTER TABLE "negotiations" DROP CONSTRAINT "negotiations_debtorId_fkey";

-- DropIndex
DROP INDEX "activity_logs_resource_resourceId_idx";

-- DropIndex
DROP INDEX "negotiations_debtorId_idx";

-- AlterTable
ALTER TABLE "activity_logs" DROP COLUMN "resource",
DROP COLUMN "resourceId",
ADD COLUMN     "entityId" TEXT,
ADD COLUMN     "entityType" TEXT,
ADD COLUMN     "ipAddress" TEXT,
ADD COLUMN     "module" TEXT NOT NULL,
ADD COLUMN     "oldValue" JSONB,
ALTER COLUMN "details" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "negotiations" DROP COLUMN "debtorId",
DROP COLUMN "installments",
DROP COLUMN "totalAmount",
ADD COLUMN     "amountRecovered" DECIMAL(12,2),
ADD COLUMN     "customerId" TEXT NOT NULL,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "discountAmount" DECIMAL(12,2),
ADD COLUMN     "discountPercent" DECIMAL(5,2),
ADD COLUMN     "originalAmount" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "plannedInstallments" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "proposedAmount" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "remainingBalance" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "payment_links" DROP COLUMN "url",
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "link" TEXT NOT NULL,
ADD COLUMN     "nome" TEXT,
ADD COLUMN     "paymentMethod" TEXT,
ADD COLUMN     "paymentPlanInstallmentId" TEXT,
ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "receipts" ADD COLUMN     "mimeType" TEXT,
ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "ddi" TEXT,
ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- DropTable
DROP TABLE "commission_rates";

-- DropTable
DROP TABLE "debtors";

-- DropEnum
DROP TYPE "DebtorStatus";

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cpfCnpj" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "ddi" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "zipCode" TEXT,
    "country" TEXT,
    "profession" TEXT,
    "tag" TEXT,
    "seller" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_notes" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_titles" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "description" TEXT,
    "costCenter" TEXT,
    "unit" TEXT,
    "paymentMethod" TEXT,
    "totalInstallments" INTEGER NOT NULL,
    "totalAmount" DECIMAL(12,2),
    "isWrittenOff" BOOLEAN NOT NULL DEFAULT false,
    "status" "FinancialTitleStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "financial_titles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "installments" (
    "id" TEXT NOT NULL,
    "financialTitleId" TEXT NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "InstallmentStatus" NOT NULL DEFAULT 'PENDING',
    "paidAmount" DECIMAL(12,2),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "installments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "negotiation_installments" (
    "negotiationId" TEXT NOT NULL,
    "installmentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "negotiation_installments_pkey" PRIMARY KEY ("negotiationId","installmentId")
);

-- CreateTable
CREATE TABLE "payment_plan_installments" (
    "id" TEXT NOT NULL,
    "negotiationId" TEXT NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "InstallmentStatus" NOT NULL DEFAULT 'PENDING',
    "paidAmount" DECIMAL(12,2),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_plan_installments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_runs" (
    "id" TEXT NOT NULL,
    "type" "SyncRunType" NOT NULL,
    "status" "SyncRunStatus" NOT NULL DEFAULT 'RUNNING',
    "triggeredById" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "totalRecords" INTEGER,
    "createdCount" INTEGER,
    "skippedCount" INTEGER,
    "updatedCount" INTEGER,
    "errorCount" INTEGER,
    "errorMessage" TEXT,

    CONSTRAINT "sync_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_source_records" (
    "id" TEXT NOT NULL,
    "syncRunId" TEXT NOT NULL,
    "sourceSystem" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "externalGroupId" TEXT,
    "action" "SyncRecordAction" NOT NULL,
    "financialTitleId" TEXT,
    "installmentId" TEXT,
    "rawPayload" JSONB NOT NULL,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_source_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_methods" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "type" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "isInstantPayment" BOOLEAN NOT NULL DEFAULT false,
    "maxInstallments" INTEGER NOT NULL DEFAULT 1,
    "minInstallmentValue" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "exclusiveToCountry" TEXT,
    "bankName" TEXT,
    "bankAccount" TEXT,
    "bankAgency" TEXT,
    "pixKey" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_rules" (
    "id" TEXT NOT NULL,
    "paymentMethod" TEXT NOT NULL,
    "percentage" DECIMAL(5,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commissions" (
    "id" TEXT NOT NULL,
    "negotiationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "paymentMethod" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "rate" DECIMAL(5,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "negotiation_notes" (
    "id" TEXT NOT NULL,
    "negotiationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "negotiation_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customers_cpfCnpj_key" ON "customers"("cpfCnpj");

-- CreateIndex
CREATE INDEX "customers_cpfCnpj_idx" ON "customers"("cpfCnpj");

-- CreateIndex
CREATE INDEX "customers_email_idx" ON "customers"("email");

-- CreateIndex
CREATE INDEX "customer_notes_customerId_idx" ON "customer_notes"("customerId");

-- CreateIndex
CREATE INDEX "financial_titles_customerId_idx" ON "financial_titles"("customerId");

-- CreateIndex
CREATE INDEX "financial_titles_status_idx" ON "financial_titles"("status");

-- CreateIndex
CREATE INDEX "installments_financialTitleId_idx" ON "installments"("financialTitleId");

-- CreateIndex
CREATE INDEX "installments_dueDate_idx" ON "installments"("dueDate");

-- CreateIndex
CREATE INDEX "installments_status_idx" ON "installments"("status");

-- CreateIndex
CREATE INDEX "payment_plan_installments_negotiationId_idx" ON "payment_plan_installments"("negotiationId");

-- CreateIndex
CREATE INDEX "sync_runs_type_idx" ON "sync_runs"("type");

-- CreateIndex
CREATE INDEX "sync_runs_status_idx" ON "sync_runs"("status");

-- CreateIndex
CREATE INDEX "sync_source_records_sourceSystem_externalId_idx" ON "sync_source_records"("sourceSystem", "externalId");

-- CreateIndex
CREATE INDEX "sync_source_records_sourceSystem_externalGroupId_idx" ON "sync_source_records"("sourceSystem", "externalGroupId");

-- CreateIndex
CREATE INDEX "sync_source_records_syncRunId_idx" ON "sync_source_records"("syncRunId");

-- CreateIndex
CREATE UNIQUE INDEX "commission_rules_paymentMethod_key" ON "commission_rules"("paymentMethod");

-- CreateIndex
CREATE UNIQUE INDEX "commissions_negotiationId_key" ON "commissions"("negotiationId");

-- CreateIndex
CREATE INDEX "commissions_userId_idx" ON "commissions"("userId");

-- CreateIndex
CREATE INDEX "negotiation_notes_negotiationId_idx" ON "negotiation_notes"("negotiationId");

-- CreateIndex
CREATE INDEX "activity_logs_module_entityId_idx" ON "activity_logs"("module", "entityId");

-- CreateIndex
CREATE INDEX "negotiations_customerId_idx" ON "negotiations"("customerId");

-- CreateIndex
CREATE INDEX "payment_links_status_idx" ON "payment_links"("status");

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_notes" ADD CONSTRAINT "customer_notes_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_notes" ADD CONSTRAINT "customer_notes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_titles" ADD CONSTRAINT "financial_titles_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "installments" ADD CONSTRAINT "installments_financialTitleId_fkey" FOREIGN KEY ("financialTitleId") REFERENCES "financial_titles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "negotiations" ADD CONSTRAINT "negotiations_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "negotiation_installments" ADD CONSTRAINT "negotiation_installments_negotiationId_fkey" FOREIGN KEY ("negotiationId") REFERENCES "negotiations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "negotiation_installments" ADD CONSTRAINT "negotiation_installments_installmentId_fkey" FOREIGN KEY ("installmentId") REFERENCES "installments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_plan_installments" ADD CONSTRAINT "payment_plan_installments_negotiationId_fkey" FOREIGN KEY ("negotiationId") REFERENCES "negotiations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_paymentPlanInstallmentId_fkey" FOREIGN KEY ("paymentPlanInstallmentId") REFERENCES "payment_plan_installments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_triggeredById_fkey" FOREIGN KEY ("triggeredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_source_records" ADD CONSTRAINT "sync_source_records_syncRunId_fkey" FOREIGN KEY ("syncRunId") REFERENCES "sync_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_source_records" ADD CONSTRAINT "sync_source_records_financialTitleId_fkey" FOREIGN KEY ("financialTitleId") REFERENCES "financial_titles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_source_records" ADD CONSTRAINT "sync_source_records_installmentId_fkey" FOREIGN KEY ("installmentId") REFERENCES "installments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_negotiationId_fkey" FOREIGN KEY ("negotiationId") REFERENCES "negotiations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "negotiation_notes" ADD CONSTRAINT "negotiation_notes_negotiationId_fkey" FOREIGN KEY ("negotiationId") REFERENCES "negotiations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "negotiation_notes" ADD CONSTRAINT "negotiation_notes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
