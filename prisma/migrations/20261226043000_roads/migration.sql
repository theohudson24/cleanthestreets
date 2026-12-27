-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "IssueType" ADD VALUE 'cracked_pavement';
ALTER TYPE "IssueType" ADD VALUE 'uneven_surface';
ALTER TYPE "IssueType" ADD VALUE 'failed_repair';
ALTER TYPE "IssueType" ADD VALUE 'other_road_damage';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ReportStatus" ADD VALUE 'closed';
ALTER TYPE "ReportStatus" ADD VALUE 'duplicate';
ALTER TYPE "ReportStatus" ADD VALUE 'referred';
ALTER TYPE "ReportStatus" ADD VALUE 'cancelled';
ALTER TYPE "ReportStatus" ADD VALUE 'possible';
ALTER TYPE "ReportStatus" ADD VALUE 'unknown';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "passwordUpdatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "city" TEXT,
ADD COLUMN     "confidence" INTEGER,
ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "dataset" TEXT,
ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "hidden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastSeen" TIMESTAMP(3),
ADD COLUMN     "originalCategory" TEXT,
ADD COLUMN     "parentId" TEXT,
ADD COLUMN     "reliability" INTEGER,
ADD COLUMN     "requestStatus" TEXT,
ADD COLUMN     "resolution" TEXT,
ADD COLUMN     "sourceClosed" TIMESTAMP(3),
ADD COLUMN     "sourceKey" TEXT,
ADD COLUMN     "sourceUpdated" TIMESTAMP(3),
ADD COLUMN     "state" TEXT,
ADD COLUMN     "submissionId" TEXT,
ALTER COLUMN "severity" DROP NOT NULL,
ALTER COLUMN "severity" DROP DEFAULT;

-- CreateTable
CREATE TABLE "Source" (
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "dataset" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "bounds" JSONB NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "cadence" INTEGER NOT NULL,
    "tolerance" INTEGER NOT NULL,
    "attempted" TIMESTAMP(3),
    "success" TIMESTAMP(3),
    "published" TIMESTAMP(3),
    "watermark" TIMESTAMP(3),
    "health" TEXT NOT NULL DEFAULT 'pending',

    CONSTRAINT "Source_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" SERIAL NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "started" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished" TIMESTAMP(3),
    "stats" JSONB,
    "error" TEXT,

    CONSTRAINT "SyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Observation" (
    "reportId" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "observed" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Observation_pkey" PRIMARY KEY ("reportId","userId")
);

-- CreateTable
CREATE TABLE "ReportEvent" (
    "id" SERIAL NOT NULL,
    "reportId" INTEGER NOT NULL,
    "actor" TEXT,
    "action" TEXT NOT NULL,
    "evidence" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Upload" (
    "id" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "metadata" JSONB,

    CONSTRAINT "Upload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Throttle" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Throttle_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "SyncRun_sourceKey_started_idx" ON "SyncRun"("sourceKey", "started");

-- CreateIndex
CREATE INDEX "Observation_reportId_observed_idx" ON "Observation"("reportId", "observed");

-- CreateIndex
CREATE INDEX "ReportEvent_reportId_at_idx" ON "ReportEvent"("reportId", "at");

-- CreateIndex
CREATE INDEX "Upload_expires_idx" ON "Upload"("expires");

-- CreateIndex
CREATE INDEX "Throttle_expires_idx" ON "Throttle"("expires");

-- CreateIndex
CREATE INDEX "Report_latitude_longitude_idx" ON "Report"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "Report_longitude_latitude_idx" ON "Report"("longitude", "latitude");

-- CreateIndex
CREATE INDEX "Report_sourceKey_status_createdAt_idx" ON "Report"("sourceKey", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Report_sourceKey_externalId_key" ON "Report"("sourceKey", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_userId_submissionId_key" ON "Report"("userId", "submissionId");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_sourceKey_fkey" FOREIGN KEY ("sourceKey") REFERENCES "Source"("key") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncRun" ADD CONSTRAINT "SyncRun_sourceKey_fkey" FOREIGN KEY ("sourceKey") REFERENCES "Source"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportEvent" ADD CONSTRAINT "ReportEvent_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;

