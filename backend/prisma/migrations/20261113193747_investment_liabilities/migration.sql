-- AlterTable
ALTER TABLE "fund_redemptions" ADD COLUMN     "person_role_id" TEXT;

-- AlterTable
ALTER TABLE "person_roles" ADD COLUMN     "account_ref" TEXT,
ADD COLUMN     "class_id" TEXT,
ADD COLUMN     "distributor_id" TEXT,
ADD COLUMN     "investor_profile" TEXT,
ADD COLUMN     "suitability" TEXT,
ADD COLUMN     "suitability_date" DATE;

-- CreateTable
CREATE TABLE "shareholder_movements" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "person_role_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "quotation_date" DATE NOT NULL,
    "settlement_date" DATE,
    "quotas" DECIMAL(30,10) NOT NULL,
    "amount" DECIMAL(30,2) NOT NULL,
    "quota_value" DECIMAL(30,10),
    "source" TEXT NOT NULL,
    "note" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "annulled_at" TIMESTAMP(3),
    "annulled_by" TEXT,
    "annul_reason" TEXT,

    CONSTRAINT "shareholder_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shareholder_movements_class_id_quotation_date_idx" ON "shareholder_movements"("class_id", "quotation_date");

-- CreateIndex
CREATE INDEX "shareholder_movements_person_role_id_idx" ON "shareholder_movements"("person_role_id");

-- CreateIndex
CREATE INDEX "shareholder_movements_fund_id_idx" ON "shareholder_movements"("fund_id");

-- CreateIndex
CREATE INDEX "person_roles_class_id_idx" ON "person_roles"("class_id");

-- AddForeignKey
ALTER TABLE "person_roles" ADD CONSTRAINT "person_roles_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_roles" ADD CONSTRAINT "person_roles_distributor_id_fkey" FOREIGN KEY ("distributor_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_redemptions" ADD CONSTRAINT "fund_redemptions_person_role_id_fkey" FOREIGN KEY ("person_role_id") REFERENCES "person_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shareholder_movements" ADD CONSTRAINT "shareholder_movements_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shareholder_movements" ADD CONSTRAINT "shareholder_movements_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shareholder_movements" ADD CONSTRAINT "shareholder_movements_person_role_id_fkey" FOREIGN KEY ("person_role_id") REFERENCES "person_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
