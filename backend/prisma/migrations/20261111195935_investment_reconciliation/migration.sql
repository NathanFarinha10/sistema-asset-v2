-- CreateTable
CREATE TABLE "reconciliation_runs" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "admin_position_id" TEXT,
    "valuation_id" TEXT,
    "method_version" TEXT NOT NULL,
    "policy" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "break_count" INTEGER NOT NULL,
    "run_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "run_by" TEXT,

    CONSTRAINT "reconciliation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reconciliation_breaks" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "instrument_id" TEXT,
    "label" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "book" DECIMAL(30,10),
    "administrator" DECIMAL(30,10),
    "difference" DECIMAL(30,10),
    "financial_impact" DECIMAL(30,10),
    "first_date" DATE NOT NULL,
    "last_date" DATE NOT NULL,
    "occurrences" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'aberta',
    "cause" TEXT,
    "cause_note" TEXT,
    "cause_by" TEXT,
    "justified_difference" DECIMAL(30,10),
    "details" JSONB NOT NULL,
    "last_run_id" TEXT,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),
    "closed_by" TEXT,
    "close_note" TEXT,

    CONSTRAINT "reconciliation_breaks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reconciliation_break_events" (
    "id" TEXT NOT NULL,
    "break_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "note" TEXT,
    "data" JSONB,
    "actor_id" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reconciliation_break_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reconciliation_runs_class_id_date_run_at_idx" ON "reconciliation_runs"("class_id", "date", "run_at");

-- CreateIndex
CREATE INDEX "reconciliation_breaks_class_id_key_status_idx" ON "reconciliation_breaks"("class_id", "key", "status");

-- CreateIndex
CREATE INDEX "reconciliation_breaks_status_last_date_idx" ON "reconciliation_breaks"("status", "last_date");

-- CreateIndex
CREATE INDEX "reconciliation_breaks_fund_id_status_idx" ON "reconciliation_breaks"("fund_id", "status");

-- CreateIndex
CREATE INDEX "reconciliation_break_events_break_id_at_idx" ON "reconciliation_break_events"("break_id", "at");

-- AddForeignKey
ALTER TABLE "reconciliation_runs" ADD CONSTRAINT "reconciliation_runs_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_runs" ADD CONSTRAINT "reconciliation_runs_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_breaks" ADD CONSTRAINT "reconciliation_breaks_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_breaks" ADD CONSTRAINT "reconciliation_breaks_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_break_events" ADD CONSTRAINT "reconciliation_break_events_break_id_fkey" FOREIGN KEY ("break_id") REFERENCES "reconciliation_breaks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
