-- CreateTable
CREATE TABLE "real_estate_events" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "proposal_id" TEXT,
    "occurred_on" DATE,
    "data" JSONB NOT NULL,
    "reverses_id" TEXT,
    "requested_by" TEXT,
    "approved_by" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" TEXT,

    CONSTRAINT "real_estate_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "real_estate_events_reverses_id_key" ON "real_estate_events"("reverses_id");

-- CreateIndex
CREATE INDEX "real_estate_events_instrument_id_recorded_at_idx" ON "real_estate_events"("instrument_id", "recorded_at");

-- CreateIndex
CREATE INDEX "real_estate_events_proposal_id_idx" ON "real_estate_events"("proposal_id");

-- AddForeignKey
ALTER TABLE "real_estate_events" ADD CONSTRAINT "real_estate_events_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "real_estate_events" ADD CONSTRAINT "real_estate_events_reverses_id_fkey" FOREIGN KEY ("reverses_id") REFERENCES "real_estate_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
