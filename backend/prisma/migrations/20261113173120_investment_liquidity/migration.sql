-- CreateTable
CREATE TABLE "instrument_liquidity_profiles" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "daily_volume" DECIMAL(30,2),
    "redemption_days" INTEGER,
    "note" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "instrument_liquidity_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "liquidity_runs" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "base_date" DATE NOT NULL,
    "net_assets" DECIMAL(30,10) NOT NULL,
    "method_version" TEXT NOT NULL,
    "inputs" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "under_pressure" BOOLEAN NOT NULL,
    "run_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "run_by" TEXT,

    CONSTRAINT "liquidity_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_redemptions" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "kind" TEXT NOT NULL,
    "client_name" TEXT NOT NULL,
    "pco_code" TEXT,
    "request_date" DATE,
    "quotation_date" DATE,
    "settlement_date" DATE NOT NULL,
    "quota_count" DECIMAL(30,10),
    "is_total" BOOLEAN NOT NULL DEFAULT false,
    "amount" DECIMAL(30,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'previsto',
    "note" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_by" TEXT,
    "closed_at" TIMESTAMP(3),
    "close_note" TEXT,

    CONSTRAINT "fund_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_cash_policies" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "min_cash_pct" DECIMAL(9,4) NOT NULL,
    "cash_override" DECIMAL(30,2),
    "consider_plan" BOOLEAN NOT NULL,
    "note" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "fund_cash_policies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "instrument_liquidity_profiles_instrument_id_valid_to_idx" ON "instrument_liquidity_profiles"("instrument_id", "valid_to");

-- CreateIndex
CREATE INDEX "liquidity_runs_fund_id_run_at_idx" ON "liquidity_runs"("fund_id", "run_at");

-- CreateIndex
CREATE INDEX "fund_redemptions_fund_id_status_settlement_date_idx" ON "fund_redemptions"("fund_id", "status", "settlement_date");

-- CreateIndex
CREATE INDEX "fund_cash_policies_fund_id_valid_to_idx" ON "fund_cash_policies"("fund_id", "valid_to");

-- AddForeignKey
ALTER TABLE "instrument_liquidity_profiles" ADD CONSTRAINT "instrument_liquidity_profiles_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "liquidity_runs" ADD CONSTRAINT "liquidity_runs_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_redemptions" ADD CONSTRAINT "fund_redemptions_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_redemptions" ADD CONSTRAINT "fund_redemptions_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_cash_policies" ADD CONSTRAINT "fund_cash_policies_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
