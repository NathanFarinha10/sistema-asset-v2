-- AlterTable
ALTER TABLE "fund_class_versions" ADD COLUMN     "administration_fee" DECIMAL(9,6),
ADD COLUMN     "custody_fee" DECIMAL(9,6),
ADD COLUMN     "management_fee" DECIMAL(9,6);

-- AlterTable
ALTER TABLE "fund_versions" ADD COLUMN     "application_quota_days" INTEGER,
ADD COLUMN     "application_settlement_days" INTEGER,
ADD COLUMN     "auditor_cnpj" VARCHAR(14),
ADD COLUMN     "auditor_name" TEXT,
ADD COLUMN     "distributor_cnpj" VARCHAR(14),
ADD COLUMN     "distributor_name" TEXT,
ADD COLUMN     "redemption_quota_days" INTEGER,
ADD COLUMN     "redemption_settlement_days" INTEGER,
ADD COLUMN     "registrar_cnpj" VARCHAR(14),
ADD COLUMN     "registrar_name" TEXT,
ADD COLUMN     "terms_day_count" TEXT;
