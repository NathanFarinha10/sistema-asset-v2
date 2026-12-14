-- CreateTable
CREATE TABLE "position_events" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "instrument_id" TEXT,
    "asset_label" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "event_date" DATE NOT NULL,
    "quantity_before" DECIMAL(30,10) NOT NULL,
    "quantity_after" DECIMAL(30,10) NOT NULL,
    "factor" DECIMAL(30,10),
    "amount" DECIMAL(30,10),
    "note" TEXT,
    "evidence_position_id" TEXT,
    "previous_position_id" TEXT,
    "suggestion" JSONB,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" TEXT,
    "annulled_at" TIMESTAMP(3),
    "annulled_by" TEXT,
    "annul_reason" TEXT,

    CONSTRAINT "position_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "position_events_class_id_event_date_idx" ON "position_events"("class_id", "event_date");

-- CreateIndex
CREATE INDEX "position_events_fund_id_event_date_idx" ON "position_events"("fund_id", "event_date");

-- CreateIndex
CREATE INDEX "position_events_instrument_id_idx" ON "position_events"("instrument_id");

-- AddForeignKey
ALTER TABLE "position_events" ADD CONSTRAINT "position_events_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_events" ADD CONSTRAINT "position_events_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_events" ADD CONSTRAINT "position_events_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_events" ADD CONSTRAINT "position_events_evidence_position_id_fkey" FOREIGN KEY ("evidence_position_id") REFERENCES "admin_positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_events" ADD CONSTRAINT "position_events_previous_position_id_fkey" FOREIGN KEY ("previous_position_id") REFERENCES "admin_positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
