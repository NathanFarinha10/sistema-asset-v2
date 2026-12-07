-- AlterTable
ALTER TABLE "approval_requests" ADD COLUMN     "assigned_to" TEXT;

-- CreateIndex
CREATE INDEX "approval_requests_assigned_to_status_idx" ON "approval_requests"("assigned_to", "status");
