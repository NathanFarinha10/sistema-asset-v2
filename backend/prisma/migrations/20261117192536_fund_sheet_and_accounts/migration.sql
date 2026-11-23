-- AlterTable
ALTER TABLE "fund_class_versions" ADD COLUMN     "application_quota_days" INTEGER,
ADD COLUMN     "application_settlement_days" INTEGER,
ADD COLUMN     "exit_fee" DECIMAL(9,6),
ADD COLUMN     "max_administration_fee" DECIMAL(9,6),
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "performance_fee" DECIMAL(9,6),
ADD COLUMN     "performance_high_water_mark" BOOLEAN,
ADD COLUMN     "performance_hurdle_index" TEXT,
ADD COLUMN     "performance_hurdle_kind" TEXT,
ADD COLUMN     "performance_hurdle_value" DECIMAL(12,6),
ADD COLUMN     "performance_method" TEXT,
ADD COLUMN     "performance_period" TEXT,
ADD COLUMN     "redemption_quota_days" INTEGER,
ADD COLUMN     "redemption_settlement_days" INTEGER,
ADD COLUMN     "target_audience" TEXT,
ADD COLUMN     "taxation" TEXT,
ADD COLUMN     "terms_day_count" TEXT;

-- AlterTable
ALTER TABLE "fund_versions" ADD COLUMN     "anbima_class" TEXT,
ADD COLUMN     "exit_fee" DECIMAL(9,6),
ADD COLUMN     "inception_date" DATE,
ADD COLUMN     "max_administration_fee" DECIMAL(9,6),
ADD COLUMN     "min_balance" DECIMAL(20,2),
ADD COLUMN     "min_initial_investment" DECIMAL(20,2),
ADD COLUMN     "min_movement" DECIMAL(20,2),
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "performance_fee" DECIMAL(9,6),
ADD COLUMN     "performance_high_water_mark" BOOLEAN,
ADD COLUMN     "performance_hurdle_index" TEXT,
ADD COLUMN     "performance_hurdle_kind" TEXT,
ADD COLUMN     "performance_hurdle_value" DECIMAL(12,6),
ADD COLUMN     "performance_method" TEXT,
ADD COLUMN     "performance_period" TEXT,
ADD COLUMN     "rating_agency_cnpj" VARCHAR(14),
ADD COLUMN     "rating_agency_name" TEXT,
ADD COLUMN     "target_audience" TEXT,
ADD COLUMN     "taxation" TEXT;

-- CreateTable
CREATE TABLE "fund_accounts" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fund_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_account_versions" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "class_id" TEXT,
    "label" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "bank_code" VARCHAR(3),
    "bank_name" TEXT,
    "branch" TEXT,
    "account_number" TEXT,
    "account_digit" TEXT,
    "account_type" TEXT,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'BRL',
    "identifier" TEXT,
    "primary" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "field_sources" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "fund_account_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fund_accounts_fund_id_idx" ON "fund_accounts"("fund_id");

-- CreateIndex
CREATE INDEX "fund_account_versions_account_id_known_to_valid_from_idx" ON "fund_account_versions"("account_id", "known_to", "valid_from");

-- AddForeignKey
ALTER TABLE "fund_accounts" ADD CONSTRAINT "fund_accounts_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_account_versions" ADD CONSTRAINT "fund_account_versions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "fund_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
