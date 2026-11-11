-- AlterTable
ALTER TABLE "market_series" ADD COLUMN     "created_by" TEXT,
ADD COLUMN     "ended_at" TIMESTAMP(3),
ADD COLUMN     "ended_by" TEXT;

-- CreateTable
CREATE TABLE "market_quote_corrections" (
    "id" TEXT NOT NULL,
    "series_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "previous_value" DECIMAL(24,10),
    "value" DECIMAL(24,10) NOT NULL,
    "reason" TEXT NOT NULL,
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT NOT NULL,
    "applied_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_quote_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_holidays" (
    "id" TEXT NOT NULL,
    "calendar" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMP(3),
    "withdrawn_by" TEXT,

    CONSTRAINT "calendar_holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "people" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "document" VARCHAR(14),
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "people_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "person_versions" (
    "id" TEXT NOT NULL,
    "person_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "trade_name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "kyc_status" TEXT NOT NULL DEFAULT 'nao_iniciado',
    "kyc_date" DATE,
    "kyc_valid_until" DATE,
    "risk_level" TEXT,
    "pep" BOOLEAN,
    "field_sources" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "person_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "person_roles" (
    "id" TEXT NOT NULL,
    "person_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "detail" TEXT,
    "fund_id" TEXT,
    "related_person_id" TEXT,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "person_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "person_documents" (
    "id" TEXT NOT NULL,
    "person_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "ref_date" DATE NOT NULL,
    "valid_to" DATE,
    "file_name" TEXT NOT NULL,
    "file_sha256" CHAR(64) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "file_type" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMP(3),
    "withdrawn_by" TEXT,
    "withdraw_reason" TEXT,

    CONSTRAINT "person_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "market_quote_corrections_series_id_date_applied_at_idx" ON "market_quote_corrections"("series_id", "date", "applied_at");

-- CreateIndex
CREATE INDEX "calendar_holidays_calendar_date_idx" ON "calendar_holidays"("calendar", "date");

-- CreateIndex
CREATE UNIQUE INDEX "people_document_key" ON "people"("document");

-- CreateIndex
CREATE INDEX "person_versions_person_id_known_to_valid_from_idx" ON "person_versions"("person_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "person_roles_person_id_valid_to_idx" ON "person_roles"("person_id", "valid_to");

-- CreateIndex
CREATE INDEX "person_roles_role_valid_to_idx" ON "person_roles"("role", "valid_to");

-- CreateIndex
CREATE INDEX "person_roles_fund_id_idx" ON "person_roles"("fund_id");

-- CreateIndex
CREATE INDEX "person_documents_person_id_idx" ON "person_documents"("person_id");

-- AddForeignKey
ALTER TABLE "market_quote_corrections" ADD CONSTRAINT "market_quote_corrections_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "market_series"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_versions" ADD CONSTRAINT "person_versions_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_roles" ADD CONSTRAINT "person_roles_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_roles" ADD CONSTRAINT "person_roles_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_roles" ADD CONSTRAINT "person_roles_related_person_id_fkey" FOREIGN KEY ("related_person_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_documents" ADD CONSTRAINT "person_documents_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
