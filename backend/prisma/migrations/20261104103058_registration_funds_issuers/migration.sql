-- CreateTable
CREATE TABLE "funds" (
    "id" TEXT NOT NULL,
    "cnpj" VARCHAR(14) NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "funds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_versions" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "anbima_type_code" TEXT,
    "manager_cnpj" VARCHAR(14),
    "manager_name" TEXT,
    "administrator_cnpj" VARCHAR(14),
    "administrator_name" TEXT,
    "custodian_cnpj" VARCHAR(14),
    "custodian_name" TEXT,
    "listed" BOOLEAN,
    "ticker" TEXT,
    "condominium" TEXT,
    "management_fee" DECIMAL(9,6),
    "administration_fee" DECIMAL(9,6),
    "custody_fee" DECIMAL(9,6),
    "field_sources" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "fund_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_identifiers" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "first_seen_on" DATE,
    "last_seen_on" DATE,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "fund_identifiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_classes" (
    "id" TEXT NOT NULL,
    "fund_id" TEXT NOT NULL,
    "legacy_key" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fund_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_class_versions" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "kind_source" TEXT NOT NULL,
    "field_sources" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "fund_class_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_class_identifiers" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "first_seen_on" DATE,
    "last_seen_on" DATE,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "fund_class_identifiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issuers" (
    "id" TEXT NOT NULL,
    "cnpj" VARCHAR(14) NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issuers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issuer_versions" (
    "id" TEXT NOT NULL,
    "issuer_id" TEXT NOT NULL,
    "name" TEXT,
    "name_source" TEXT,
    "house_fund_id" TEXT,
    "field_sources" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "issuer_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "funds_cnpj_key" ON "funds"("cnpj");

-- CreateIndex
CREATE INDEX "fund_versions_fund_id_known_to_valid_from_idx" ON "fund_versions"("fund_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "fund_versions_manager_cnpj_known_to_idx" ON "fund_versions"("manager_cnpj", "known_to");

-- CreateIndex
CREATE INDEX "fund_identifiers_kind_value_known_to_idx" ON "fund_identifiers"("kind", "value", "known_to");

-- CreateIndex
CREATE INDEX "fund_identifiers_fund_id_known_to_idx" ON "fund_identifiers"("fund_id", "known_to");

-- CreateIndex
CREATE UNIQUE INDEX "fund_classes_fund_id_legacy_key_key" ON "fund_classes"("fund_id", "legacy_key");

-- CreateIndex
CREATE INDEX "fund_class_versions_class_id_known_to_valid_from_idx" ON "fund_class_versions"("class_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "fund_class_identifiers_kind_value_known_to_idx" ON "fund_class_identifiers"("kind", "value", "known_to");

-- CreateIndex
CREATE INDEX "fund_class_identifiers_class_id_known_to_idx" ON "fund_class_identifiers"("class_id", "known_to");

-- CreateIndex
CREATE UNIQUE INDEX "issuers_cnpj_key" ON "issuers"("cnpj");

-- CreateIndex
CREATE INDEX "issuer_versions_issuer_id_known_to_valid_from_idx" ON "issuer_versions"("issuer_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "issuer_versions_house_fund_id_idx" ON "issuer_versions"("house_fund_id");

-- AddForeignKey
ALTER TABLE "fund_versions" ADD CONSTRAINT "fund_versions_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_identifiers" ADD CONSTRAINT "fund_identifiers_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_classes" ADD CONSTRAINT "fund_classes_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "funds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_class_versions" ADD CONSTRAINT "fund_class_versions_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_class_identifiers" ADD CONSTRAINT "fund_class_identifiers_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "fund_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issuer_versions" ADD CONSTRAINT "issuer_versions_issuer_id_fkey" FOREIGN KEY ("issuer_id") REFERENCES "issuers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issuer_versions" ADD CONSTRAINT "issuer_versions_house_fund_id_fkey" FOREIGN KEY ("house_fund_id") REFERENCES "funds"("id") ON DELETE SET NULL ON UPDATE CASCADE;
