-- CreateTable
CREATE TABLE "fund_capital_flows" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "offering" TEXT,
    "flow_date" DATE NOT NULL,
    "amount" DECIMAL(30,2) NOT NULL,
    "quotas" DECIMAL(30,10),
    "source" TEXT NOT NULL,
    "note" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "annulled_at" TIMESTAMP(3),
    "annulled_by" TEXT,
    "annul_reason" TEXT,

    CONSTRAINT "fund_capital_flows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fund_capital_flows_fund_id_flow_date_idx" ON "fund_capital_flows"("fund_id", "flow_date");

-- CreateIndex
CREATE INDEX "fund_capital_flows_class_id_flow_date_idx" ON "fund_capital_flows"("class_id", "flow_date");

-- AddForeignKey
ALTER TABLE "fund_capital_flows" ADD CONSTRAINT "fund_capital_flows_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_capital_flows" ADD CONSTRAINT "fund_capital_flows_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
