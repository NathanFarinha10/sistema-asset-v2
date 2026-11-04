-- CreateEnum
CREATE TYPE "IngestionRunStatus" AS ENUM ('RUNNING', 'DONE', 'REFUSED', 'FAILED');

-- CreateTable
CREATE TABLE "ingestion_files" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "original_name" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "received_by" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ingestion_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ingestion_runs" (
    "id" TEXT NOT NULL,
    "file_id" TEXT NOT NULL,
    "layout" TEXT NOT NULL,
    "parser_version" TEXT NOT NULL,
    "status" "IngestionRunStatus" NOT NULL,
    "generator" TEXT,
    "findings" JSONB NOT NULL,
    "trigger" TEXT NOT NULL,
    "requested_by" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "ingestion_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_positions" (
    "id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "fund_index" INTEGER NOT NULL,
    "fund_cnpj" VARCHAR(14) NOT NULL,
    "header_isin" TEXT,
    "position_date" DATE NOT NULL,
    "fund_id" TEXT,
    "class_id" TEXT,
    "class_match" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "file_fund_name" TEXT,
    "fund_type_code" TEXT,
    "administrator_cnpj" TEXT,
    "administrator_name" TEXT,
    "manager_cnpj" TEXT,
    "manager_name" TEXT,
    "custodian_cnpj" TEXT,
    "custodian_name" TEXT,
    "anbima_code" TEXT,
    "quota_value" DECIMAL(30,10) NOT NULL,
    "quota_count" DECIMAL(30,10) NOT NULL,
    "net_assets" DECIMAL(30,10) NOT NULL,
    "total_assets" DECIMAL(30,10) NOT NULL,
    "receivables" DECIMAL(30,10),
    "payables" DECIMAL(30,10),
    "quotas_to_issue" DECIMAL(30,10),
    "quotas_to_redeem" DECIMAL(30,10),
    "header" JSONB NOT NULL,
    "expenses" JSONB,
    "other_expenses" JSONB NOT NULL,
    "brokerage" JSONB NOT NULL,
    "reconciled" BOOLEAN NOT NULL,
    "checks" JSONB NOT NULL,
    "findings" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "admin_positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_position_lines" (
    "id" TEXT NOT NULL,
    "position_id" TEXT NOT NULL,
    "line_order" INTEGER NOT NULL,
    "block" TEXT NOT NULL,
    "code" TEXT,
    "isin" TEXT,
    "description" TEXT NOT NULL,
    "issuer_cnpj" TEXT,
    "indexer" TEXT,
    "maturity" DATE,
    "quantity" DECIMAL(30,10),
    "unit_price" DECIMAL(30,10),
    "market_value" DECIMAL(30,10) NOT NULL,
    "notional" DECIMAL(30,10) NOT NULL,
    "operation" CHAR(1),
    "provision_pct" DECIMAL(30,10),
    "risk_level" TEXT,
    "exposure" TEXT NOT NULL,
    "instrument_id" TEXT,
    "fields" JSONB NOT NULL,
    "repo" JSONB,

    CONSTRAINT "admin_position_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_position_provisions" (
    "id" TEXT NOT NULL,
    "position_id" TEXT NOT NULL,
    "provision_order" INTEGER NOT NULL,
    "code" TEXT,
    "direction" CHAR(1),
    "date" DATE,
    "value" DECIMAL(30,10),

    CONSTRAINT "admin_position_provisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ingestion_files_sha256_key" ON "ingestion_files"("sha256");

-- CreateIndex
CREATE INDEX "ingestion_files_source_received_at_idx" ON "ingestion_files"("source", "received_at");

-- CreateIndex
CREATE INDEX "ingestion_runs_file_id_started_at_idx" ON "ingestion_runs"("file_id", "started_at");

-- CreateIndex
CREATE INDEX "ingestion_runs_status_started_at_idx" ON "ingestion_runs"("status", "started_at");

-- CreateIndex
CREATE INDEX "admin_positions_fund_cnpj_position_date_known_to_idx" ON "admin_positions"("fund_cnpj", "position_date", "known_to");

-- CreateIndex
CREATE INDEX "admin_positions_class_id_position_date_known_to_idx" ON "admin_positions"("class_id", "position_date", "known_to");

-- CreateIndex
CREATE INDEX "admin_positions_status_known_to_idx" ON "admin_positions"("status", "known_to");

-- CreateIndex
CREATE UNIQUE INDEX "admin_positions_run_id_fund_index_key" ON "admin_positions"("run_id", "fund_index");

-- CreateIndex
CREATE INDEX "admin_position_lines_position_id_line_order_idx" ON "admin_position_lines"("position_id", "line_order");

-- CreateIndex
CREATE INDEX "admin_position_lines_instrument_id_idx" ON "admin_position_lines"("instrument_id");

-- CreateIndex
CREATE INDEX "admin_position_lines_isin_idx" ON "admin_position_lines"("isin");

-- CreateIndex
CREATE INDEX "admin_position_provisions_position_id_idx" ON "admin_position_provisions"("position_id");

-- AddForeignKey
ALTER TABLE "ingestion_runs" ADD CONSTRAINT "ingestion_runs_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "ingestion_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_positions" ADD CONSTRAINT "admin_positions_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "ingestion_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_positions" ADD CONSTRAINT "admin_positions_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_positions" ADD CONSTRAINT "admin_positions_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_position_lines" ADD CONSTRAINT "admin_position_lines_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "admin_positions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_position_lines" ADD CONSTRAINT "admin_position_lines_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_position_provisions" ADD CONSTRAINT "admin_position_provisions_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "admin_positions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
