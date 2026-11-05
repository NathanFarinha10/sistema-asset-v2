-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "trade_date" DATE NOT NULL,
    "settlement_date" DATE,
    "description" TEXT NOT NULL,
    "reverses_id" TEXT,
    "source" TEXT NOT NULL,
    "reconstruction" BOOLEAN NOT NULL DEFAULT false,
    "source_ref" JSONB,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" TEXT,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_legs" (
    "id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "leg_order" INTEGER NOT NULL,
    "account" TEXT NOT NULL,
    "instrument_id" TEXT,
    "quantity" DECIMAL(30,10),
    "amount" DECIMAL(30,10) NOT NULL,
    "note" TEXT,

    CONSTRAINT "ledger_legs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_cutoffs" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "cutoff_date" DATE NOT NULL,
    "source_position_id" TEXT NOT NULL,
    "opening_entry_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "decided_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_cutoffs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_reverses_id_key" ON "ledger_entries"("reverses_id");

-- CreateIndex
CREATE INDEX "ledger_entries_class_id_trade_date_idx" ON "ledger_entries"("class_id", "trade_date");

-- CreateIndex
CREATE INDEX "ledger_entries_fund_id_trade_date_idx" ON "ledger_entries"("fund_id", "trade_date");

-- CreateIndex
CREATE INDEX "ledger_legs_entry_id_leg_order_idx" ON "ledger_legs"("entry_id", "leg_order");

-- CreateIndex
CREATE INDEX "ledger_legs_instrument_id_idx" ON "ledger_legs"("instrument_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_cutoffs_class_id_key" ON "ledger_cutoffs"("class_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_cutoffs_opening_entry_id_key" ON "ledger_cutoffs"("opening_entry_id");

-- CreateIndex
CREATE INDEX "ledger_cutoffs_fund_id_idx" ON "ledger_cutoffs"("fund_id");

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_reverses_id_fkey" FOREIGN KEY ("reverses_id") REFERENCES "ledger_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_legs" ADD CONSTRAINT "ledger_legs_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "ledger_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_legs" ADD CONSTRAINT "ledger_legs_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_cutoffs" ADD CONSTRAINT "ledger_cutoffs_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_cutoffs" ADD CONSTRAINT "ledger_cutoffs_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_cutoffs" ADD CONSTRAINT "ledger_cutoffs_source_position_id_fkey" FOREIGN KEY ("source_position_id") REFERENCES "admin_positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_cutoffs" ADD CONSTRAINT "ledger_cutoffs_opening_entry_id_fkey" FOREIGN KEY ("opening_entry_id") REFERENCES "ledger_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
