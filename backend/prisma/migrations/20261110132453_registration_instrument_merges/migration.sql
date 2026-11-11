-- CreateTable
CREATE TABLE "instrument_merges" (
    "id" TEXT NOT NULL,
    "origin_instrument_id" TEXT NOT NULL,
    "target_instrument_id" TEXT NOT NULL,
    "proposal_id" TEXT,
    "reason" TEXT NOT NULL,
    "requested_by" TEXT,
    "approved_by" TEXT,
    "merged_at" TIMESTAMP(3) NOT NULL,
    "moved" JSONB NOT NULL,
    "undone_at" TIMESTAMP(3),
    "undone_by" TEXT,
    "undo_reason" TEXT,

    CONSTRAINT "instrument_merges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "instrument_merges_origin_instrument_id_idx" ON "instrument_merges"("origin_instrument_id");

-- CreateIndex
CREATE INDEX "instrument_merges_target_instrument_id_undone_at_idx" ON "instrument_merges"("target_instrument_id", "undone_at");

-- AddForeignKey
ALTER TABLE "instrument_merges" ADD CONSTRAINT "instrument_merges_origin_instrument_id_fkey" FOREIGN KEY ("origin_instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instrument_merges" ADD CONSTRAINT "instrument_merges_target_instrument_id_fkey" FOREIGN KEY ("target_instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
