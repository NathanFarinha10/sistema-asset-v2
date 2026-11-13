-- CreateTable
CREATE TABLE "compliance_settings" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "basis" TEXT NOT NULL,
    "profile" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "compliance_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compliance_rules" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "target" TEXT,
    "limit_pct" DECIMAL(9,4) NOT NULL,
    "direction" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "clause" TEXT NOT NULL,
    "note" TEXT,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "compliance_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compliance_runs" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "scope_key" TEXT NOT NULL,
    "basis" TEXT NOT NULL,
    "profile" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "base_date" DATE NOT NULL,
    "net_assets" DECIMAL(30,10) NOT NULL,
    "method_version" TEXT NOT NULL,
    "rules" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "breach_count" INTEGER NOT NULL,
    "blocking_count" INTEGER NOT NULL,
    "run_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "run_by" TEXT,

    CONSTRAINT "compliance_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compliance_breaches" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "scope_key" TEXT NOT NULL,
    "rule_key" TEXT NOT NULL,
    "rule_name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "target" TEXT,
    "severity" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "limit_pct" DECIMAL(9,4) NOT NULL,
    "direction" TEXT NOT NULL,
    "actual" DECIMAL(18,6) NOT NULL,
    "first_date" DATE NOT NULL,
    "last_date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'aberto',
    "exception_until" DATE,
    "exception_note" TEXT,
    "exception_by" TEXT,
    "details" JSONB NOT NULL,
    "last_run_id" TEXT,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),
    "closed_by" TEXT,
    "close_note" TEXT,

    CONSTRAINT "compliance_breaches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compliance_breach_events" (
    "id" TEXT NOT NULL,
    "breach_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "note" TEXT,
    "data" JSONB,
    "actor_id" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "compliance_breach_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "compliance_settings_fund_id_valid_to_idx" ON "compliance_settings"("fund_id", "valid_to");

-- CreateIndex
CREATE INDEX "compliance_rules_fund_id_valid_to_idx" ON "compliance_rules"("fund_id", "valid_to");

-- CreateIndex
CREATE INDEX "compliance_runs_scope_key_run_at_idx" ON "compliance_runs"("scope_key", "run_at");

-- CreateIndex
CREATE INDEX "compliance_runs_fund_id_date_idx" ON "compliance_runs"("fund_id", "date");

-- CreateIndex
CREATE INDEX "compliance_breaches_scope_key_rule_key_status_idx" ON "compliance_breaches"("scope_key", "rule_key", "status");

-- CreateIndex
CREATE INDEX "compliance_breaches_status_last_date_idx" ON "compliance_breaches"("status", "last_date");

-- CreateIndex
CREATE INDEX "compliance_breaches_fund_id_status_idx" ON "compliance_breaches"("fund_id", "status");

-- CreateIndex
CREATE INDEX "compliance_breach_events_breach_id_at_idx" ON "compliance_breach_events"("breach_id", "at");

-- AddForeignKey
ALTER TABLE "compliance_settings" ADD CONSTRAINT "compliance_settings_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compliance_rules" ADD CONSTRAINT "compliance_rules_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compliance_rules" ADD CONSTRAINT "compliance_rules_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compliance_runs" ADD CONSTRAINT "compliance_runs_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compliance_runs" ADD CONSTRAINT "compliance_runs_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compliance_breaches" ADD CONSTRAINT "compliance_breaches_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compliance_breaches" ADD CONSTRAINT "compliance_breaches_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compliance_breach_events" ADD CONSTRAINT "compliance_breach_events_breach_id_fkey" FOREIGN KEY ("breach_id") REFERENCES "compliance_breaches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
