-- AlterTable
ALTER TABLE "opportunity_viabilities" ADD COLUMN     "administration_fee" DECIMAL(9,4),
ADD COLUMN     "collateral" TEXT,
ADD COLUMN     "liquidity" TEXT,
ADD COLUMN     "minimum_raise" DECIMAL(20,2),
ADD COLUMN     "performance_fee" DECIMAL(9,4),
ADD COLUMN     "subordination_pct" DECIMAL(9,4),
ADD COLUMN     "target_audience" TEXT;

-- CreateTable
CREATE TABLE "opportunity_viability_classes" (
    "id" TEXT NOT NULL,
    "viability_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "class_type" TEXT NOT NULL,
    "target_amount" DECIMAL(20,2),
    "expected_return" DECIMAL(9,4),
    "return_basis" TEXT,

    CONSTRAINT "opportunity_viability_classes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "opportunity_viability_classes_viability_id_position_idx" ON "opportunity_viability_classes"("viability_id", "position");

-- AddForeignKey
ALTER TABLE "opportunity_viability_classes" ADD CONSTRAINT "opportunity_viability_classes_viability_id_fkey" FOREIGN KEY ("viability_id") REFERENCES "opportunity_viabilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
