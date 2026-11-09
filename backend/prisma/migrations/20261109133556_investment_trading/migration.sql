-- CreateTable
CREATE TABLE "trade_operations" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "instrument_id" TEXT,
    "side" TEXT NOT NULL,
    "segment" TEXT NOT NULL,
    "private_credit" BOOLEAN NOT NULL,
    "asset_label" TEXT NOT NULL,
    "issuer_label" TEXT,
    "indexer" TEXT,
    "amount" DECIMAL(30,10) NOT NULL,
    "quantity" DECIMAL(30,10),
    "unit_price" DECIMAL(30,10),
    "rate" DECIMAL(20,8),
    "maturity" DATE,
    "thesis" TEXT NOT NULL,
    "base_position_id" TEXT,
    "base_date" DATE,
    "base_net_assets" DECIMAL(30,10),
    "approval_limit_pct" DECIMAL(9,4) NOT NULL,
    "approval_limit_id" TEXT,
    "pct_of_net_assets" DECIMAL(20,8),
    "requires_committee" BOOLEAN NOT NULL,
    "committee_item_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'em_andamento',
    "requested_by" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "trade_operations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trade_operation_events" (
    "id" TEXT NOT NULL,
    "operation_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "result" TEXT,
    "note" TEXT,
    "approved_on" DATE,
    "committee_item_id" TEXT,
    "impact" JSONB,
    "engine_version" TEXT,
    "order_date" DATE,
    "order_quantity" DECIMAL(30,10),
    "order_price" DECIMAL(30,10),
    "counterparty" TEXT,
    "status_after" TEXT NOT NULL,
    "recorded_by" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trade_operation_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trade_operation_bookings" (
    "id" TEXT NOT NULL,
    "operation_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "ledger_entry_id" TEXT NOT NULL,
    "linked_by" TEXT,
    "linked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trade_operation_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trade_approval_limits" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "limit_pct" DECIMAL(9,4) NOT NULL,
    "valid_from" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "recorded_by" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trade_approval_limits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "committee_minutes" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "meeting_date" DATE NOT NULL,
    "title" TEXT NOT NULL,
    "agenda" TEXT,
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "decision" TEXT,
    "conditions" TEXT,
    "notes" TEXT,
    "esg" JSONB NOT NULL,
    "impact" JSONB,
    "engine_version" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "supersedes_id" TEXT,
    "legacy" BOOLEAN NOT NULL DEFAULT false,
    "legacy_ref" JSONB,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_by" TEXT,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "committee_minutes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "committee_items" (
    "id" TEXT NOT NULL,
    "minute_id" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "instrument_id" TEXT,
    "asset_label" TEXT NOT NULL,
    "max_amount" DECIMAL(30,10) NOT NULL,
    "notes" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "committee_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "committee_votes" (
    "id" TEXT NOT NULL,
    "minute_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "vote" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "committee_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "trade_operations_committee_item_id_key" ON "trade_operations"("committee_item_id");

-- CreateIndex
CREATE INDEX "trade_operations_fund_id_status_idx" ON "trade_operations"("fund_id", "status");

-- CreateIndex
CREATE INDEX "trade_operations_status_requested_at_idx" ON "trade_operations"("status", "requested_at");

-- CreateIndex
CREATE INDEX "trade_operation_events_operation_id_recorded_at_idx" ON "trade_operation_events"("operation_id", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "trade_operation_bookings_ledger_entry_id_key" ON "trade_operation_bookings"("ledger_entry_id");

-- CreateIndex
CREATE INDEX "trade_operation_bookings_operation_id_idx" ON "trade_operation_bookings"("operation_id");

-- CreateIndex
CREATE INDEX "trade_approval_limits_fund_id_valid_from_idx" ON "trade_approval_limits"("fund_id", "valid_from");

-- CreateIndex
CREATE UNIQUE INDEX "committee_minutes_supersedes_id_key" ON "committee_minutes"("supersedes_id");

-- CreateIndex
CREATE INDEX "committee_minutes_fund_id_meeting_date_idx" ON "committee_minutes"("fund_id", "meeting_date");

-- CreateIndex
CREATE INDEX "committee_minutes_status_idx" ON "committee_minutes"("status");

-- CreateIndex
CREATE INDEX "committee_items_minute_id_idx" ON "committee_items"("minute_id");

-- CreateIndex
CREATE UNIQUE INDEX "committee_votes_minute_id_user_id_key" ON "committee_votes"("minute_id", "user_id");

-- AddForeignKey
ALTER TABLE "trade_operations" ADD CONSTRAINT "trade_operations_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operations" ADD CONSTRAINT "trade_operations_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operations" ADD CONSTRAINT "trade_operations_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operations" ADD CONSTRAINT "trade_operations_base_position_id_fkey" FOREIGN KEY ("base_position_id") REFERENCES "admin_positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operations" ADD CONSTRAINT "trade_operations_approval_limit_id_fkey" FOREIGN KEY ("approval_limit_id") REFERENCES "trade_approval_limits"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operations" ADD CONSTRAINT "trade_operations_committee_item_id_fkey" FOREIGN KEY ("committee_item_id") REFERENCES "committee_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operation_events" ADD CONSTRAINT "trade_operation_events_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "trade_operations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operation_bookings" ADD CONSTRAINT "trade_operation_bookings_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "trade_operations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operation_bookings" ADD CONSTRAINT "trade_operation_bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "trade_operation_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operation_bookings" ADD CONSTRAINT "trade_operation_bookings_ledger_entry_id_fkey" FOREIGN KEY ("ledger_entry_id") REFERENCES "ledger_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_approval_limits" ADD CONSTRAINT "trade_approval_limits_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_minutes" ADD CONSTRAINT "committee_minutes_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_minutes" ADD CONSTRAINT "committee_minutes_supersedes_id_fkey" FOREIGN KEY ("supersedes_id") REFERENCES "committee_minutes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_items" ADD CONSTRAINT "committee_items_minute_id_fkey" FOREIGN KEY ("minute_id") REFERENCES "committee_minutes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_items" ADD CONSTRAINT "committee_items_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_votes" ADD CONSTRAINT "committee_votes_minute_id_fkey" FOREIGN KEY ("minute_id") REFERENCES "committee_minutes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_votes" ADD CONSTRAINT "committee_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
