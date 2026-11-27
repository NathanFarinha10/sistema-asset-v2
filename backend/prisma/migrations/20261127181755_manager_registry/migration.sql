-- CreateTable
CREATE TABLE "manager_profile_versions" (
    "id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "legal_name" TEXT,
    "cvm_code" VARCHAR(10),
    "anbima_code" VARCHAR(20),
    "cvm_category" TEXT,
    "authorization_ref" TEXT,
    "authorization_date" DATE,
    "started_on" DATE,
    "status" TEXT NOT NULL DEFAULT 'ativa',
    "website" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address_line" TEXT,
    "city" TEXT,
    "state" VARCHAR(2),
    "zip" VARCHAR(8),
    "notes" TEXT,
    "field_sources" JSONB NOT NULL,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "known_from" TIMESTAMP(3) NOT NULL,
    "known_to" TIMESTAMP(3),
    "recorded_by" TEXT,

    CONSTRAINT "manager_profile_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manager_officers" (
    "id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_by" TEXT,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "manager_officers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manager_documents" (
    "id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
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

    CONSTRAINT "manager_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "manager_profile_versions_unit_id_known_to_valid_from_idx" ON "manager_profile_versions"("unit_id", "known_to", "valid_from");

-- CreateIndex
CREATE INDEX "manager_officers_unit_id_valid_to_idx" ON "manager_officers"("unit_id", "valid_to");

-- CreateIndex
CREATE INDEX "manager_officers_role_valid_to_idx" ON "manager_officers"("role", "valid_to");

-- CreateIndex
CREATE INDEX "manager_documents_unit_id_idx" ON "manager_documents"("unit_id");

-- AddForeignKey
ALTER TABLE "manager_profile_versions" ADD CONSTRAINT "manager_profile_versions_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_officers" ADD CONSTRAINT "manager_officers_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manager_documents" ADD CONSTRAINT "manager_documents_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
