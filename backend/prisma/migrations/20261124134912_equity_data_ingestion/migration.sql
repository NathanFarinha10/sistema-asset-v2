-- CreateTable
CREATE TABLE "equity_import_batches" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "reference_date" DATE NOT NULL,
    "files" JSONB NOT NULL,
    "counts" JSONB NOT NULL,
    "findings" JSONB NOT NULL,
    "imported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "imported_by" TEXT,

    CONSTRAINT "equity_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_flow_rows" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "event" TEXT,
    "values" JSONB NOT NULL,
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),

    CONSTRAINT "equity_flow_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_capital_movements" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "value" DECIMAL(18,2) NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'modelado_planilha',
    "note" TEXT,
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),

    CONSTRAINT "equity_capital_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_valuations" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "valuation_date" DATE NOT NULL,
    "method" TEXT NOT NULL,
    "value" DECIMAL(18,2) NOT NULL,
    "basis" TEXT NOT NULL DEFAULT 'projeto_100',
    "note" TEXT,
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),

    CONSTRAINT "equity_valuations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_measurements" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "measured_on" DATE NOT NULL,
    "construction_pct" DECIMAL(7,4),
    "sales_pct" DECIMAL(7,4),
    "accumulated_revenue" DECIMAL(18,2),
    "accumulated_cost" DECIMAL(18,2),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),

    CONSTRAINT "equity_measurements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_project_facts" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "facts" JSONB NOT NULL,
    "valid_from" DATE NOT NULL,
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),

    CONSTRAINT "equity_project_facts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "equity_flow_rows_instrument_id_known_to_month_idx" ON "equity_flow_rows"("instrument_id", "known_to", "month");

-- CreateIndex
CREATE INDEX "equity_flow_rows_batch_id_idx" ON "equity_flow_rows"("batch_id");

-- CreateIndex
CREATE INDEX "equity_capital_movements_instrument_id_known_to_date_idx" ON "equity_capital_movements"("instrument_id", "known_to", "date");

-- CreateIndex
CREATE INDEX "equity_capital_movements_batch_id_idx" ON "equity_capital_movements"("batch_id");

-- CreateIndex
CREATE INDEX "equity_valuations_instrument_id_known_to_valuation_date_idx" ON "equity_valuations"("instrument_id", "known_to", "valuation_date");

-- CreateIndex
CREATE INDEX "equity_valuations_batch_id_idx" ON "equity_valuations"("batch_id");

-- CreateIndex
CREATE INDEX "equity_measurements_instrument_id_known_to_measured_on_idx" ON "equity_measurements"("instrument_id", "known_to", "measured_on");

-- CreateIndex
CREATE INDEX "equity_measurements_batch_id_idx" ON "equity_measurements"("batch_id");

-- CreateIndex
CREATE INDEX "equity_project_facts_instrument_id_known_to_valid_from_idx" ON "equity_project_facts"("instrument_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "equity_project_facts_batch_id_idx" ON "equity_project_facts"("batch_id");

-- AddForeignKey
ALTER TABLE "equity_flow_rows" ADD CONSTRAINT "equity_flow_rows_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_flow_rows" ADD CONSTRAINT "equity_flow_rows_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "equity_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_capital_movements" ADD CONSTRAINT "equity_capital_movements_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_capital_movements" ADD CONSTRAINT "equity_capital_movements_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "equity_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_valuations" ADD CONSTRAINT "equity_valuations_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_valuations" ADD CONSTRAINT "equity_valuations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "equity_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_measurements" ADD CONSTRAINT "equity_measurements_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_measurements" ADD CONSTRAINT "equity_measurements_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "equity_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_project_facts" ADD CONSTRAINT "equity_project_facts_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_project_facts" ADD CONSTRAINT "equity_project_facts_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "equity_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
