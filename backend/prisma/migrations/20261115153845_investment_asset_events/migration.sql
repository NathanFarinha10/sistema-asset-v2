-- CreateTable
CREATE TABLE "asset_events" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "record_date" DATE NOT NULL,
    "payment_date" DATE NOT NULL,
    "per_unit" DECIMAL(30,12) NOT NULL,
    "note" TEXT,
    "requested_by" TEXT,
    "approved_by" TEXT,
    "approval_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "annulled_at" TIMESTAMP(3),
    "annulled_by" TEXT,
    "annul_reason" TEXT,

    CONSTRAINT "asset_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "asset_events_instrument_id_record_date_idx" ON "asset_events"("instrument_id", "record_date");

-- AddForeignKey
ALTER TABLE "asset_events" ADD CONSTRAINT "asset_events_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
