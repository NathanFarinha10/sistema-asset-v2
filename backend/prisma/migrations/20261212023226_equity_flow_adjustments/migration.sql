-- CreateTable
CREATE TABLE "equity_flow_adjustments" (
    "id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "rubric" TEXT NOT NULL,
    "value" DECIMAL(18,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "base_value" DECIMAL(18,2),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "equity_flow_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "equity_flow_adjustments_instrument_id_known_to_month_idx" ON "equity_flow_adjustments"("instrument_id", "known_to", "month");

-- AddForeignKey
ALTER TABLE "equity_flow_adjustments" ADD CONSTRAINT "equity_flow_adjustments_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
