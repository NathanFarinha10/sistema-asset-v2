-- AlterTable
ALTER TABLE "fund_versions" ADD COLUMN     "listing_venue" TEXT,
ADD COLUMN     "portfolio_manager_user_id" TEXT;

-- CreateTable
CREATE TABLE "fund_fee_types" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "built_in" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fund_fee_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_fees" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT,
    "type_id" TEXT NOT NULL,
    "rate" DECIMAL(9,6),
    "base" TEXT NOT NULL DEFAULT 'patrimonial',
    "min_monthly" DECIMAL(20,2),
    "initial_months" INTEGER,
    "initial_rate" DECIMAL(9,6),
    "initial_min_monthly" DECIMAL(20,2),
    "notes" TEXT,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "fund_fees_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fund_fee_types_code_key" ON "fund_fee_types"("code");

-- CreateIndex
CREATE INDEX "fund_fees_fund_id_valid_to_idx" ON "fund_fees"("fund_id", "valid_to");

-- CreateIndex
CREATE INDEX "fund_fees_type_id_idx" ON "fund_fees"("type_id");

-- AddForeignKey
ALTER TABLE "fund_fees" ADD CONSTRAINT "fund_fees_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_fees" ADD CONSTRAINT "fund_fees_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_fees" ADD CONSTRAINT "fund_fees_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "fund_fee_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
