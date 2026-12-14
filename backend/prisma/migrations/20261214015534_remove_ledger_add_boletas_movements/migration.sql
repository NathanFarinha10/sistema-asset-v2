-- As ligações das operações da esteira com lançamentos do livro perdem o sentido com a saída do livro (adendo de 14/12/2026 ao ADR 0003): a coluna nova é obrigatória, então as linhas antigas saem antes.
DELETE FROM "trade_operation_bookings";

-- DropForeignKey
ALTER TABLE "ledger_cutoffs" DROP CONSTRAINT "ledger_cutoffs_class_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_cutoffs" DROP CONSTRAINT "ledger_cutoffs_fund_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_cutoffs" DROP CONSTRAINT "ledger_cutoffs_opening_entry_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_cutoffs" DROP CONSTRAINT "ledger_cutoffs_source_position_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_entries" DROP CONSTRAINT "ledger_entries_class_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_entries" DROP CONSTRAINT "ledger_entries_fund_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_entries" DROP CONSTRAINT "ledger_entries_reverses_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_legs" DROP CONSTRAINT "ledger_legs_entry_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_legs" DROP CONSTRAINT "ledger_legs_instrument_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_valuations" DROP CONSTRAINT "ledger_valuations_class_id_fkey";

-- DropForeignKey
ALTER TABLE "ledger_valuations" DROP CONSTRAINT "ledger_valuations_fund_id_fkey";

-- DropForeignKey
ALTER TABLE "reconciliation_break_events" DROP CONSTRAINT "reconciliation_break_events_break_id_fkey";

-- DropForeignKey
ALTER TABLE "reconciliation_breaks" DROP CONSTRAINT "reconciliation_breaks_class_id_fkey";

-- DropForeignKey
ALTER TABLE "reconciliation_breaks" DROP CONSTRAINT "reconciliation_breaks_fund_id_fkey";

-- DropForeignKey
ALTER TABLE "reconciliation_runs" DROP CONSTRAINT "reconciliation_runs_class_id_fkey";

-- DropForeignKey
ALTER TABLE "reconciliation_runs" DROP CONSTRAINT "reconciliation_runs_fund_id_fkey";

-- DropForeignKey
ALTER TABLE "trade_operation_bookings" DROP CONSTRAINT "trade_operation_bookings_ledger_entry_id_fkey";

-- DropIndex
DROP INDEX "trade_operation_bookings_ledger_entry_id_key";

-- AlterTable
ALTER TABLE "trade_operation_bookings" DROP COLUMN "ledger_entry_id",
ADD COLUMN     "boleta_id" TEXT NOT NULL;

-- DropTable
DROP TABLE "ledger_cutoffs";

-- DropTable
DROP TABLE "ledger_entries";

-- DropTable
DROP TABLE "ledger_legs";

-- DropTable
DROP TABLE "ledger_valuations";

-- DropTable
DROP TABLE "reconciliation_break_events";

-- DropTable
DROP TABLE "reconciliation_breaks";

-- DropTable
DROP TABLE "reconciliation_runs";

-- CreateTable
CREATE TABLE "boletas" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "trade_date" DATE NOT NULL,
    "settlement_date" DATE,
    "instrument_id" TEXT NOT NULL,
    "quantity" DECIMAL(30,10) NOT NULL,
    "unit_price" DECIMAL(30,10) NOT NULL,
    "costs" DECIMAL(30,10) NOT NULL DEFAULT 0,
    "description" TEXT NOT NULL,
    "counterparty" TEXT,
    "source" TEXT NOT NULL,
    "source_ref" JSONB,
    "status" TEXT NOT NULL DEFAULT 'registrada',
    "cancelled_at" TIMESTAMP(3),
    "cancelled_by" TEXT,
    "cancel_reason" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" TEXT,

    CONSTRAINT "boletas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_movements" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "instrument_id" TEXT,
    "asset_label" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "movement_date" DATE NOT NULL,
    "quantity" DECIMAL(30,10) NOT NULL,
    "unit_price" DECIMAL(30,10),
    "amount" DECIMAL(30,10),
    "origin" TEXT NOT NULL,
    "boleta_id" TEXT,
    "evidence_position_id" TEXT,
    "previous_position_id" TEXT,
    "suggestion" JSONB,
    "note" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" TEXT,
    "annulled_at" TIMESTAMP(3),
    "annulled_by" TEXT,
    "annul_reason" TEXT,

    CONSTRAINT "fund_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "boletas_class_id_trade_date_idx" ON "boletas"("class_id", "trade_date");

-- CreateIndex
CREATE INDEX "boletas_fund_id_trade_date_idx" ON "boletas"("fund_id", "trade_date");

-- CreateIndex
CREATE INDEX "boletas_status_trade_date_idx" ON "boletas"("status", "trade_date");

-- CreateIndex
CREATE UNIQUE INDEX "fund_movements_boleta_id_key" ON "fund_movements"("boleta_id");

-- CreateIndex
CREATE INDEX "fund_movements_class_id_movement_date_idx" ON "fund_movements"("class_id", "movement_date");

-- CreateIndex
CREATE INDEX "fund_movements_fund_id_movement_date_idx" ON "fund_movements"("fund_id", "movement_date");

-- CreateIndex
CREATE INDEX "fund_movements_instrument_id_idx" ON "fund_movements"("instrument_id");

-- CreateIndex
CREATE UNIQUE INDEX "trade_operation_bookings_boleta_id_key" ON "trade_operation_bookings"("boleta_id");

-- AddForeignKey
ALTER TABLE "boletas" ADD CONSTRAINT "boletas_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boletas" ADD CONSTRAINT "boletas_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boletas" ADD CONSTRAINT "boletas_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_movements" ADD CONSTRAINT "fund_movements_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_movements" ADD CONSTRAINT "fund_movements_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_movements" ADD CONSTRAINT "fund_movements_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_movements" ADD CONSTRAINT "fund_movements_boleta_id_fkey" FOREIGN KEY ("boleta_id") REFERENCES "boletas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_movements" ADD CONSTRAINT "fund_movements_evidence_position_id_fkey" FOREIGN KEY ("evidence_position_id") REFERENCES "admin_positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_movements" ADD CONSTRAINT "fund_movements_previous_position_id_fkey" FOREIGN KEY ("previous_position_id") REFERENCES "admin_positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_operation_bookings" ADD CONSTRAINT "trade_operation_bookings_boleta_id_fkey" FOREIGN KEY ("boleta_id") REFERENCES "boletas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
