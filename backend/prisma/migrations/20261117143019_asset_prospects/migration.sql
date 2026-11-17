-- AlterTable
ALTER TABLE "pipeline_documents" ADD COLUMN     "asset_prospect_id" TEXT;

-- CreateTable
CREATE TABLE "asset_prospects" (
    "id" TEXT NOT NULL,
    "track" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "counterparty_name" TEXT,
    "counterparty_cnpj" VARCHAR(14),
    "code" TEXT,
    "indexer" TEXT,
    "rate" DECIMAL(9,4),
    "maturity_date" DATE,
    "amount" DECIMAL(20,2),
    "desk" TEXT,
    "owner_id" TEXT,
    "stage" TEXT NOT NULL,
    "lost_reason" TEXT,
    "recommendation" TEXT,
    "notes" TEXT,
    "instrument_id" TEXT,
    "trade_operation_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "asset_prospects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_prospect_stage_events" (
    "id" TEXT NOT NULL,
    "prospect_id" TEXT NOT NULL,
    "from_stage" TEXT,
    "to_stage" TEXT NOT NULL,
    "note" TEXT,
    "by" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_prospect_stage_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_prospect_checks" (
    "id" TEXT NOT NULL,
    "prospect_id" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "done_by" TEXT,
    "done_at" TIMESTAMP(3),

    CONSTRAINT "asset_prospect_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "asset_prospects_track_stage_idx" ON "asset_prospects"("track", "stage");

-- CreateIndex
CREATE INDEX "asset_prospect_stage_events_prospect_id_at_idx" ON "asset_prospect_stage_events"("prospect_id", "at");

-- CreateIndex
CREATE INDEX "asset_prospect_checks_prospect_id_stage_order_idx" ON "asset_prospect_checks"("prospect_id", "stage", "order");

-- CreateIndex
CREATE INDEX "pipeline_documents_asset_prospect_id_idx" ON "pipeline_documents"("asset_prospect_id");

-- AddForeignKey
ALTER TABLE "pipeline_documents" ADD CONSTRAINT "pipeline_documents_asset_prospect_id_fkey" FOREIGN KEY ("asset_prospect_id") REFERENCES "asset_prospects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_prospects" ADD CONSTRAINT "asset_prospects_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_prospects" ADD CONSTRAINT "asset_prospects_trade_operation_id_fkey" FOREIGN KEY ("trade_operation_id") REFERENCES "trade_operations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_prospect_stage_events" ADD CONSTRAINT "asset_prospect_stage_events_prospect_id_fkey" FOREIGN KEY ("prospect_id") REFERENCES "asset_prospects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_prospect_checks" ADD CONSTRAINT "asset_prospect_checks_prospect_id_fkey" FOREIGN KEY ("prospect_id") REFERENCES "asset_prospects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
