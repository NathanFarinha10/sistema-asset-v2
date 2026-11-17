-- AlterTable
ALTER TABLE "opportunity_stage_events" ADD COLUMN     "approved_by" TEXT,
ADD COLUMN     "committee_date" DATE;

-- CreateTable
CREATE TABLE "opportunity_viabilities" (
    "id" TEXT NOT NULL,
    "opportunity_id" TEXT NOT NULL,
    "target_amount" DECIMAL(20,2),
    "expected_return" DECIMAL(9,4),
    "return_basis" TEXT,
    "management_fee" DECIMAL(9,4),
    "term_months" INTEGER,
    "verdict" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "study_document_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "opportunity_viabilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pipeline_documents" (
    "id" TEXT NOT NULL,
    "opportunity_id" TEXT,
    "structuring_fund_id" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_sha256" CHAR(64) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "file_type" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMP(3),
    "withdrawn_by" TEXT,
    "withdraw_reason" TEXT,

    CONSTRAINT "pipeline_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pipeline_participants" (
    "id" TEXT NOT NULL,
    "opportunity_id" TEXT,
    "structuring_fund_id" TEXT,
    "role" TEXT NOT NULL,
    "person_id" TEXT NOT NULL,
    "notes" TEXT,
    "added_by" TEXT,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMP(3),
    "removed_by" TEXT,

    CONSTRAINT "pipeline_participants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "opportunity_viabilities_opportunity_id_created_at_idx" ON "opportunity_viabilities"("opportunity_id", "created_at");

-- CreateIndex
CREATE INDEX "pipeline_documents_opportunity_id_idx" ON "pipeline_documents"("opportunity_id");

-- CreateIndex
CREATE INDEX "pipeline_documents_structuring_fund_id_idx" ON "pipeline_documents"("structuring_fund_id");

-- CreateIndex
CREATE INDEX "pipeline_participants_opportunity_id_idx" ON "pipeline_participants"("opportunity_id");

-- CreateIndex
CREATE INDEX "pipeline_participants_structuring_fund_id_idx" ON "pipeline_participants"("structuring_fund_id");

-- AddForeignKey
ALTER TABLE "opportunity_viabilities" ADD CONSTRAINT "opportunity_viabilities_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_viabilities" ADD CONSTRAINT "opportunity_viabilities_study_document_id_fkey" FOREIGN KEY ("study_document_id") REFERENCES "pipeline_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipeline_documents" ADD CONSTRAINT "pipeline_documents_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipeline_documents" ADD CONSTRAINT "pipeline_documents_structuring_fund_id_fkey" FOREIGN KEY ("structuring_fund_id") REFERENCES "structuring_funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipeline_participants" ADD CONSTRAINT "pipeline_participants_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipeline_participants" ADD CONSTRAINT "pipeline_participants_structuring_fund_id_fkey" FOREIGN KEY ("structuring_fund_id") REFERENCES "structuring_funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipeline_participants" ADD CONSTRAINT "pipeline_participants_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
