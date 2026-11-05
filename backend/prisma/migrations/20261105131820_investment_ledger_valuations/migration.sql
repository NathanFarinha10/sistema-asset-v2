-- CreateTable
CREATE TABLE "ledger_valuations" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "valuation_date" DATE NOT NULL,
    "known_at" TIMESTAMP(3) NOT NULL,
    "trigger" TEXT NOT NULL,
    "position_version" TEXT NOT NULL,
    "pricing_version" TEXT NOT NULL,
    "pricing_policy" JSONB NOT NULL,
    "entry_count" INTEGER NOT NULL,
    "last_entry_at" TIMESTAMP(3),
    "lines" JSONB NOT NULL,
    "assets" DECIMAL(30,10) NOT NULL,
    "cash" DECIMAL(30,10) NOT NULL,
    "receivables" DECIMAL(30,10) NOT NULL,
    "payables" DECIMAL(30,10) NOT NULL,
    "net_assets" DECIMAL(30,10) NOT NULL,
    "quotas" DECIMAL(30,10) NOT NULL,
    "quota_value" DECIMAL(30,12),
    "missing_prices" INTEGER NOT NULL,
    "stale_prices" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "official_source" TEXT,
    "official_position_id" TEXT,
    "official_quota_value" DECIMAL(30,12),
    "official_net_assets" DECIMAL(30,10),
    "difference_bps" DECIMAL(20,8),
    "net_assets_difference" DECIMAL(30,10),
    "run_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "run_by" TEXT,

    CONSTRAINT "ledger_valuations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ledger_valuations_class_id_valuation_date_run_at_idx" ON "ledger_valuations"("class_id", "valuation_date", "run_at");

-- CreateIndex
CREATE INDEX "ledger_valuations_fund_id_valuation_date_idx" ON "ledger_valuations"("fund_id", "valuation_date");

-- AddForeignKey
ALTER TABLE "ledger_valuations" ADD CONSTRAINT "ledger_valuations_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_valuations" ADD CONSTRAINT "ledger_valuations_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
