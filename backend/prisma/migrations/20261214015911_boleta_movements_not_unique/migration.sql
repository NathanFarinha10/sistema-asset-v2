-- DropIndex
DROP INDEX "fund_movements_boleta_id_key";

-- CreateIndex
CREATE INDEX "fund_movements_boleta_id_idx" ON "fund_movements"("boleta_id");
