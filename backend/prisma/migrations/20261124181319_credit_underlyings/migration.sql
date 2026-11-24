-- CreateTable
CREATE TABLE "credit_import_batches" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "reference_date" DATE NOT NULL,
    "files" JSONB NOT NULL,
    "counts" JSONB NOT NULL,
    "findings" JSONB NOT NULL,
    "imported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "imported_by" TEXT,

    CONSTRAINT "credit_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_vehicles" (
    "id" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_vehicle_versions" (
    "id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fund_id" TEXT,
    "notes" TEXT,
    "source" TEXT NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "credit_vehicle_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_contract_facts" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "vehicle_id" TEXT,
    "data_base" DATE NOT NULL,
    "source" TEXT NOT NULL,
    "debtor_name" TEXT,
    "balance" DECIMAL(18,2) NOT NULL,
    "collateral_value" DECIMAL(18,2),
    "overdue_amount" DECIMAL(18,2),
    "days_past_due" INTEGER,
    "paid_installments" INTEGER,
    "total_installments" INTEGER,
    "rate" DECIMAL(9,4),
    "indexer" TEXT,
    "duration" DECIMAL(9,4),
    "maturity" DATE,
    "issued_month" TEXT,
    "issued_amount" DECIMAL(18,2),
    "purpose" TEXT,
    "behavior" JSONB,
    "amortization" TEXT,
    "details" JSONB NOT NULL,
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),

    CONSTRAINT "credit_contract_facts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_field_corrections" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "reason" TEXT,
    "source" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "credit_field_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_execution_events" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "occurred_on" DATE,
    "note" TEXT,
    "source" TEXT NOT NULL,
    "reverses_id" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" TEXT,

    CONSTRAINT "credit_execution_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "credit_vehicle_versions_vehicle_id_known_to_valid_from_idx" ON "credit_vehicle_versions"("vehicle_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "credit_vehicle_versions_name_known_to_idx" ON "credit_vehicle_versions"("name", "known_to");

-- CreateIndex
CREATE INDEX "credit_vehicle_versions_fund_id_idx" ON "credit_vehicle_versions"("fund_id");

-- CreateIndex
CREATE INDEX "credit_contract_facts_instrument_id_known_to_data_base_idx" ON "credit_contract_facts"("instrument_id", "known_to", "data_base");

-- CreateIndex
CREATE INDEX "credit_contract_facts_batch_id_idx" ON "credit_contract_facts"("batch_id");

-- CreateIndex
CREATE INDEX "credit_contract_facts_vehicle_id_idx" ON "credit_contract_facts"("vehicle_id");

-- CreateIndex
CREATE INDEX "credit_field_corrections_instrument_id_known_to_field_idx" ON "credit_field_corrections"("instrument_id", "known_to", "field");

-- CreateIndex
CREATE UNIQUE INDEX "credit_execution_events_reverses_id_key" ON "credit_execution_events"("reverses_id");

-- CreateIndex
CREATE INDEX "credit_execution_events_instrument_id_recorded_at_idx" ON "credit_execution_events"("instrument_id", "recorded_at");

-- AddForeignKey
ALTER TABLE "credit_vehicle_versions" ADD CONSTRAINT "credit_vehicle_versions_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "credit_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_vehicle_versions" ADD CONSTRAINT "credit_vehicle_versions_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_contract_facts" ADD CONSTRAINT "credit_contract_facts_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_contract_facts" ADD CONSTRAINT "credit_contract_facts_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "credit_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_contract_facts" ADD CONSTRAINT "credit_contract_facts_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "credit_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_field_corrections" ADD CONSTRAINT "credit_field_corrections_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_execution_events" ADD CONSTRAINT "credit_execution_events_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_execution_events" ADD CONSTRAINT "credit_execution_events_reverses_id_fkey" FOREIGN KEY ("reverses_id") REFERENCES "credit_execution_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
