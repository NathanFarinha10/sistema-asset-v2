-- CreateTable
CREATE TABLE "opportunity_approvals" (
    "id" TEXT NOT NULL,
    "opportunity_id" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "approval_key" TEXT NOT NULL,
    "approver_id" TEXT NOT NULL,
    "decided_on" DATE NOT NULL,
    "note" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "revoked_by" TEXT,
    "revoke_reason" TEXT,

    CONSTRAINT "opportunity_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunity_checklist_items" (
    "id" TEXT NOT NULL,
    "opportunity_id" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "item_key" TEXT NOT NULL,
    "done_by" TEXT,
    "done_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undone_at" TIMESTAMP(3),
    "undone_by" TEXT,

    CONSTRAINT "opportunity_checklist_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "opportunity_approvals_opportunity_id_stage_idx" ON "opportunity_approvals"("opportunity_id", "stage");

-- CreateIndex
CREATE INDEX "opportunity_checklist_items_opportunity_id_stage_idx" ON "opportunity_checklist_items"("opportunity_id", "stage");

-- AddForeignKey
ALTER TABLE "opportunity_approvals" ADD CONSTRAINT "opportunity_approvals_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_checklist_items" ADD CONSTRAINT "opportunity_checklist_items_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
