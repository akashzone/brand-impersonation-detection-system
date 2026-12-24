-- CreateTable
CREATE TABLE "PageScreenshot" (
    "id" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "image" BYTEA NOT NULL,

    CONSTRAINT "PageScreenshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PageScreenshot_reportId_idx" ON "PageScreenshot"("reportId");

-- AddForeignKey
ALTER TABLE "PageScreenshot" ADD CONSTRAINT "PageScreenshot_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AnalysisReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
