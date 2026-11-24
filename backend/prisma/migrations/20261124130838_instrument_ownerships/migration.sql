-- CreateTable
CREATE TABLE "instrument_ownerships" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "holders" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "note" TEXT,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "instrument_ownerships_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "instrument_ownerships_instrument_id_known_to_valid_from_idx" ON "instrument_ownerships"("instrument_id", "known_to", "valid_from");

-- AddForeignKey
ALTER TABLE "instrument_ownerships" ADD CONSTRAINT "instrument_ownerships_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
