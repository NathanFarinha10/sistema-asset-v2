-- AlterTable
ALTER TABLE "instrument_documents" ADD COLUMN     "occurrence_id" TEXT;

-- AlterTable
ALTER TABLE "manager_documents" ADD COLUMN     "occurrence_id" TEXT;

-- AlterTable
ALTER TABLE "obligation_series" ADD COLUMN     "instrument_id" TEXT,
ADD COLUMN     "manager_unit_id" TEXT,
ALTER COLUMN "fund_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "instrument_documents_occurrence_id_idx" ON "instrument_documents"("occurrence_id");

-- CreateIndex
CREATE INDEX "manager_documents_occurrence_id_idx" ON "manager_documents"("occurrence_id");

-- CreateIndex
CREATE INDEX "obligation_series_manager_unit_id_idx" ON "obligation_series"("manager_unit_id");

-- CreateIndex
CREATE INDEX "obligation_series_instrument_id_idx" ON "obligation_series"("instrument_id");

-- AddForeignKey
ALTER TABLE "instrument_documents" ADD CONSTRAINT "instrument_documents_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "obligation_occurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligation_series" ADD CONSTRAINT "obligation_series_manager_unit_id_fkey" FOREIGN KEY ("manager_unit_id") REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligation_series" ADD CONSTRAINT "obligation_series_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_documents" ADD CONSTRAINT "manager_documents_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "obligation_occurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Exatamente um sujeito por obrigação: o fundo, a gestora ou o ativo (a classe só vale com o fundo).
ALTER TABLE "obligation_series" ADD CONSTRAINT "obligation_series_one_subject_check" CHECK (
    (CASE WHEN "fund_id" IS NULL THEN 0 ELSE 1 END)
  + (CASE WHEN "manager_unit_id" IS NULL THEN 0 ELSE 1 END)
  + (CASE WHEN "instrument_id" IS NULL THEN 0 ELSE 1 END) = 1
  AND ("class_id" IS NULL OR "fund_id" IS NOT NULL)
);
