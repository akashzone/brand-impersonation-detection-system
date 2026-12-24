-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "RiskTier" AS ENUM ('UNVERIFIED', 'CAUTION', 'HIGH_RISK');

-- CreateEnum
CREATE TYPE "ModuleName" AS ENUM ('M1', 'M2', 'M3', 'M4');

-- CreateEnum
CREATE TYPE "ModuleStatus" AS ENUM ('APPLIED', 'NOT_APPLICABLE', 'UNAVAILABLE', 'INCONCLUSIVE', 'FAILED');

-- CreateTable
CREATE TABLE "AnalysisReport" (
    "id" UUID NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'QUEUED',
    "stage" TEXT,
    "score" INTEGER,
    "tier" "RiskTier",
    "tierFromScore" "RiskTier",
    "isComplete" BOOLEAN,
    "community" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalysisReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TemporaryInput" (
    "reportId" UUID NOT NULL,
    "message" TEXT,
    "senderEmail" TEXT,
    "screenshot" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TemporaryInput_pkey" PRIMARY KEY ("reportId")
);

-- CreateTable
CREATE TABLE "ModuleResult" (
    "id" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "module" "ModuleName" NOT NULL,
    "status" "ModuleStatus" NOT NULL,
    "score" INTEGER,
    "weight" INTEGER NOT NULL,
    "points" DOUBLE PRECISION NOT NULL,
    "explanation" TEXT NOT NULL,
    "observations" JSONB NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "durationMs" INTEGER,

    CONSTRAINT "ModuleResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvidenceItem" (
    "id" UUID NOT NULL,
    "moduleResultId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "ruleId" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "subject" TEXT,

    CONSTRAINT "EvidenceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "actor" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnalysisReport_expiresAt_idx" ON "AnalysisReport"("expiresAt");

-- CreateIndex
CREATE INDEX "TemporaryInput_createdAt_idx" ON "TemporaryInput"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ModuleResult_reportId_module_key" ON "ModuleResult"("reportId", "module");

-- CreateIndex
CREATE INDEX "EvidenceItem_moduleResultId_idx" ON "EvidenceItem"("moduleResultId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_targetType_targetId_idx" ON "AuditLog"("targetType", "targetId");

-- AddForeignKey
ALTER TABLE "TemporaryInput" ADD CONSTRAINT "TemporaryInput_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AnalysisReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModuleResult" ADD CONSTRAINT "ModuleResult_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AnalysisReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceItem" ADD CONSTRAINT "EvidenceItem_moduleResultId_fkey" FOREIGN KEY ("moduleResultId") REFERENCES "ModuleResult"("id") ON DELETE CASCADE ON UPDATE CASCADE;
