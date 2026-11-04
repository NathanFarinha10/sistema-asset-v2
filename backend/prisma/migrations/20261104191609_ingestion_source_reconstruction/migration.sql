-- AlterTable
ALTER TABLE "admin_positions" ADD COLUMN     "legacy_id" TEXT,
ADD COLUMN     "legacy_meta" JSONB,
ADD COLUMN     "reconstruction" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'xml_anbima';

-- CreateIndex
CREATE UNIQUE INDEX "admin_positions_legacy_id_key" ON "admin_positions"("legacy_id");

-- CreateIndex
CREATE INDEX "admin_positions_fund_cnpj_source_position_date_known_to_idx" ON "admin_positions"("fund_cnpj", "source", "position_date", "known_to");
