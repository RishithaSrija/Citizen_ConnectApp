ALTER TABLE "Complaint"
  ADD COLUMN "assignedOfficerId" TEXT,
  ADD COLUMN "contactName" TEXT,
  ADD COLUMN "contactEmail" TEXT;

ALTER TABLE "ComplaintImage"
  ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'SUPPORTING';

ALTER TABLE "StatusUpdate"
  ADD COLUMN "previousStatus" TEXT,
  ADD COLUMN "newStatus" TEXT,
  ADD COLUMN "eventType" TEXT NOT NULL DEFAULT 'STATUS_CHANGE',
  ADD COLUMN "visibility" TEXT NOT NULL DEFAULT 'PUBLIC',
  ADD COLUMN "updatedById" TEXT;

ALTER TABLE "Complaint" DROP CONSTRAINT "Complaint_citizenId_fkey";
ALTER TABLE "Complaint"
  ADD CONSTRAINT "Complaint_citizenId_fkey"
  FOREIGN KEY ("citizenId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StatusUpdate" DROP CONSTRAINT "StatusUpdate_complaintId_fkey";
ALTER TABLE "StatusUpdate"
  ADD CONSTRAINT "StatusUpdate_complaintId_fkey"
  FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

WITH ordered_updates AS (
  SELECT "id", "status",
         LAG("status") OVER (PARTITION BY "complaintId" ORDER BY "timestamp", "id") AS previous_status
  FROM "StatusUpdate"
)
UPDATE "StatusUpdate" AS target
SET "previousStatus" = ordered_updates.previous_status,
    "newStatus" = ordered_updates.status,
    "eventType" = 'LEGACY'
FROM ordered_updates
WHERE target."id" = ordered_updates."id";

CREATE INDEX "Complaint_assignedOfficerId_idx" ON "Complaint"("assignedOfficerId");
CREATE INDEX "StatusUpdate_complaintId_timestamp_idx" ON "StatusUpdate"("complaintId", "timestamp");
CREATE INDEX "StatusUpdate_updatedById_idx" ON "StatusUpdate"("updatedById");

ALTER TABLE "Complaint"
  ADD CONSTRAINT "Complaint_assignedOfficerId_fkey"
  FOREIGN KEY ("assignedOfficerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "StatusUpdate"
  ADD CONSTRAINT "StatusUpdate_updatedById_fkey"
  FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
