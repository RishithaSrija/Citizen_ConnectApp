ALTER TABLE "Notification"
  ADD COLUMN "type" TEXT NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN "eventKey" TEXT,
  ADD COLUMN "complaintId" TEXT,
  ADD COLUMN "emailStatus" TEXT NOT NULL DEFAULT 'NONE',
  ADD COLUMN "emailAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lastEmailAttemptAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Notification_eventKey_key" ON "Notification"("eventKey");
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
CREATE INDEX "Notification_userId_read_createdAt_idx" ON "Notification"("userId", "read", "createdAt");
CREATE INDEX "Notification_emailStatus_lastEmailAttemptAt_idx" ON "Notification"("emailStatus", "lastEmailAttemptAt");

ALTER TABLE "Notification" ADD CONSTRAINT "Notification_complaintId_fkey"
  FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE SET NULL ON UPDATE CASCADE;
