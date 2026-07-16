-- CreateTable
CREATE TABLE "sync_locks" (
    "id" TEXT NOT NULL,
    "syncRunId" TEXT,
    "lockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_locks_pkey" PRIMARY KEY ("id")
);
