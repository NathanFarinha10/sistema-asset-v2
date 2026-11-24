-- CreateTable
CREATE TABLE "credit_analysis_entries" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL DEFAULT '',
    "value" JSONB NOT NULL,
    "cleared" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,
    "approved_by" TEXT,
    "approval_request_id" TEXT,

    CONSTRAINT "credit_analysis_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_collaterals" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "has_retention" BOOLEAN,
    "initial_retained" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "target_ltv" DECIMAL(6,2),
    "review_months" INTEGER,
    "next_review" DATE,
    "forced_sale_value" DECIMAL(18,2),
    "appraisal_date" DATE,
    "state" TEXT,
    "location" TEXT,
    "typology" TEXT,
    "area_m2" DECIMAL(12,2),
    "folder_url" TEXT,
    "reason" TEXT,
    "source" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "credit_collaterals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_collateral_transfers" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "occurred_on" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "note" TEXT,
    "reverses_id" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" TEXT,

    CONSTRAINT "credit_collateral_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "credit_analysis_entries_instrument_id_known_to_kind_idx" ON "credit_analysis_entries"("instrument_id", "known_to", "kind");

-- CreateIndex
CREATE INDEX "credit_collaterals_instrument_id_known_to_idx" ON "credit_collaterals"("instrument_id", "known_to");

-- CreateIndex
CREATE UNIQUE INDEX "credit_collateral_transfers_reverses_id_key" ON "credit_collateral_transfers"("reverses_id");

-- CreateIndex
CREATE INDEX "credit_collateral_transfers_instrument_id_occurred_on_idx" ON "credit_collateral_transfers"("instrument_id", "occurred_on");

-- AddForeignKey
ALTER TABLE "credit_analysis_entries" ADD CONSTRAINT "credit_analysis_entries_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_collaterals" ADD CONSTRAINT "credit_collaterals_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_collateral_transfers" ADD CONSTRAINT "credit_collateral_transfers_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_collateral_transfers" ADD CONSTRAINT "credit_collateral_transfers_reverses_id_fkey" FOREIGN KEY ("reverses_id") REFERENCES "credit_collateral_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
