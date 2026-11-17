-- CreateTable
CREATE TABLE "opportunities" (
    "id" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "person_id" TEXT,
    "fund_id" TEXT,
    "product" TEXT,
    "expected_amount" DECIMAL(20,2),
    "probability_pct" INTEGER,
    "expected_close_date" DATE,
    "owner_id" TEXT,
    "stage" TEXT NOT NULL,
    "lost_reason" TEXT,
    "notes" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "opportunities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunity_stage_events" (
    "id" TEXT NOT NULL,
    "opportunity_id" TEXT NOT NULL,
    "from_stage" TEXT,
    "to_stage" TEXT NOT NULL,
    "note" TEXT,
    "by" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "opportunity_stage_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "structuring_funds" (
    "id" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fund_type" TEXT NOT NULL,
    "target_amount" DECIMAL(20,2),
    "owner_id" TEXT,
    "opportunity_id" TEXT,
    "fund_id" TEXT,
    "status" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "structuring_funds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "structuring_activities" (
    "id" TEXT NOT NULL,
    "structuring_fund_id" TEXT NOT NULL,
    "phase_order" INTEGER NOT NULL,
    "phase" TEXT NOT NULL,
    "stage_order" INTEGER NOT NULL,
    "stage" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "owner_id" TEXT,
    "due_date" DATE,
    "completed_at" TIMESTAMP(3),
    "completed_by" TEXT,

    CONSTRAINT "structuring_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operational_funds" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "notes" TEXT,
    "marked_by" TEXT,
    "marked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unmarked_at" TIMESTAMP(3),
    "unmarked_by" TEXT,

    CONSTRAINT "operational_funds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capture_targets" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "target_amount" DECIMAL(20,2) NOT NULL,
    "due_date" DATE,
    "notes" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "ended_by" TEXT,

    CONSTRAINT "capture_targets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "opportunities_area_stage_idx" ON "opportunities"("area", "stage");

-- CreateIndex
CREATE INDEX "opportunity_stage_events_opportunity_id_at_idx" ON "opportunity_stage_events"("opportunity_id", "at");

-- CreateIndex
CREATE INDEX "structuring_funds_area_status_idx" ON "structuring_funds"("area", "status");

-- CreateIndex
CREATE INDEX "structuring_activities_structuring_fund_id_phase_order_stag_idx" ON "structuring_activities"("structuring_fund_id", "phase_order", "stage_order", "order");

-- CreateIndex
CREATE INDEX "operational_funds_area_unmarked_at_idx" ON "operational_funds"("area", "unmarked_at");

-- CreateIndex
CREATE INDEX "capture_targets_ended_at_idx" ON "capture_targets"("ended_at");

-- AddForeignKey
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_stage_events" ADD CONSTRAINT "opportunity_stage_events_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "structuring_funds" ADD CONSTRAINT "structuring_funds_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "structuring_funds" ADD CONSTRAINT "structuring_funds_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "structuring_activities" ADD CONSTRAINT "structuring_activities_structuring_fund_id_fkey" FOREIGN KEY ("structuring_fund_id") REFERENCES "structuring_funds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operational_funds" ADD CONSTRAINT "operational_funds_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capture_targets" ADD CONSTRAINT "capture_targets_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capture_targets" ADD CONSTRAINT "capture_targets_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
