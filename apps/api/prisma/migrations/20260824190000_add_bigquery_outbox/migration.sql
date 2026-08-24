-- CreateEnum
CREATE TYPE "BigQueryOutboxStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "bigquery_outbox" (
    "id" TEXT NOT NULL,
    "negotiationId" TEXT NOT NULL,
    "status" "BigQueryOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "bigquery_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bigquery_outbox_status_createdAt_idx" ON "bigquery_outbox"("status", "createdAt");
