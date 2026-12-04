ALTER TABLE "Complaint"
  ADD COLUMN "aiAnalysis" JSONB,
  ADD COLUMN "aiEmbedding" JSONB;

CREATE INDEX "Complaint_createdAt_category_idx" ON "Complaint"("createdAt", "category");
