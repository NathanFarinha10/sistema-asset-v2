-- AlterTable
ALTER TABLE "fund_capital_flows" ADD COLUMN     "replaces_id" TEXT;

-- CreateIndex
CREATE INDEX "fund_capital_flows_replaces_id_idx" ON "fund_capital_flows"("replaces_id");

-- AddForeignKey
ALTER TABLE "fund_capital_flows" ADD CONSTRAINT "fund_capital_flows_replaces_id_fkey" FOREIGN KEY ("replaces_id") REFERENCES "fund_capital_flows"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
