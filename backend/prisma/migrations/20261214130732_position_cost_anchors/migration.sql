-- CreateTable
CREATE TABLE "position_cost_anchors" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "asset_label" TEXT NOT NULL,
    "anchor_date" DATE NOT NULL,
    "quantity" DECIMAL(30,10) NOT NULL,
    "average_price" DECIMAL(30,10) NOT NULL,
    "reason" TEXT NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" TEXT,
    "annulled_at" TIMESTAMP(3),
    "annulled_by" TEXT,
    "annul_reason" TEXT,

    CONSTRAINT "position_cost_anchors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "position_cost_anchors_class_id_instrument_id_anchor_date_idx" ON "position_cost_anchors"("class_id", "instrument_id", "anchor_date");

-- CreateIndex
CREATE INDEX "position_cost_anchors_fund_id_idx" ON "position_cost_anchors"("fund_id");

-- AddForeignKey
ALTER TABLE "position_cost_anchors" ADD CONSTRAINT "position_cost_anchors_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_cost_anchors" ADD CONSTRAINT "position_cost_anchors_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_cost_anchors" ADD CONSTRAINT "position_cost_anchors_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
