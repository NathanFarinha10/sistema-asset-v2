-- CreateTable
CREATE TABLE "fund_quota_events" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" DECIMAL(30,10),
    "per_quota" DECIMAL(30,12),
    "factor" DECIMAL(30,12),
    "note" TEXT,
    "source" TEXT NOT NULL,
    "second_eye" BOOLEAN NOT NULL,
    "requested_by" TEXT,
    "approved_by" TEXT,
    "approval_id" TEXT,
    "legacy_origin" TEXT,
    "legacy_author" TEXT,
    "legacy_created_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "annulled_at" TIMESTAMP(3),
    "annulled_by" TEXT,
    "annul_reason" TEXT,

    CONSTRAINT "fund_quota_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fund_quota_events_class_id_date_idx" ON "fund_quota_events"("class_id", "date");

-- CreateIndex
CREATE INDEX "fund_quota_events_fund_id_kind_idx" ON "fund_quota_events"("fund_id", "kind");

-- AddForeignKey
ALTER TABLE "fund_quota_events" ADD CONSTRAINT "fund_quota_events_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_quota_events" ADD CONSTRAINT "fund_quota_events_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
